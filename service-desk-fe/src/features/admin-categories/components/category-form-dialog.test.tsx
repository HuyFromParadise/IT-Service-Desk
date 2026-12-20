import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  CategoryResponse,
  DepartmentResponse,
} from "@/types/api";
import type { CategoryRow } from "../model";
import { CategoryFormDialog } from "./category-form-dialog";

const mocks = vi.hoisted(() => ({
  createCategory: vi.fn(),
  updateCategory: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../api", () => ({
  createCategory: mocks.createCategory,
  updateCategory: mocks.updateCategory,
}));

vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

const CATEGORIES: CategoryRow[] = [
  {
    id: 1,
    name: "Hardware",
    description: "Laptops and monitors",
    defaultDepartmentId: 2,
    defaultDepartmentName: "Engineering",
    active: true,
    createdAt: "2026-12-01T08:00:00.000Z",
    ticketCount: 2,
  },
  {
    id: 2,
    name: "Legacy",
    description: null,
    defaultDepartmentId: null,
    defaultDepartmentName: null,
    active: false,
    createdAt: "2026-11-01T08:00:00.000Z",
    ticketCount: 1,
  },
];

const DEPARTMENTS: DepartmentResponse[] = [
  {
    id: 2,
    name: "Engineering",
    description: null,
    userCount: 3,
    createdAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-01T08:00:00.000Z",
  },
];

const CREATED: CategoryResponse = {
  id: 9,
  name: "Printer",
  description: "Office printers",
  defaultDepartmentId: 2,
  defaultDepartmentName: "Engineering",
  active: false,
  createdAt: "2026-12-20T08:00:00.000Z",
};

function renderDialog(category: CategoryRow | null = null) {
  const onOpenChange = vi.fn();
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <CategoryFormDialog
        open
        onOpenChange={onOpenChange}
        category={category}
        categories={CATEGORIES}
        departments={DEPARTMENTS}
      />
    </QueryClientProvider>,
  );
  return { onOpenChange };
}

describe("CategoryFormDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createCategory.mockResolvedValue(CREATED);
    mocks.updateCategory.mockResolvedValue({ ...CATEGORIES[0], name: "Devices" });
  });

  it("creates a category with trimmed fields, default department and status", async () => {
    const user = userEvent.setup();
    const { onOpenChange } = renderDialog();

    await user.type(screen.getByLabelText("Category Name"), "  Printer ");
    await user.type(
      screen.getByLabelText("Description"),
      "  Office printers ",
    );
    await user.selectOptions(
      screen.getByLabelText("Default Department"),
      "2",
    );
    await user.selectOptions(screen.getByLabelText("Status"), "INACTIVE");
    await user.click(screen.getByRole("button", { name: "Create Category" }));

    await waitFor(() => {
      expect(mocks.createCategory).toHaveBeenCalledWith({
        name: "Printer",
        description: "Office printers",
        defaultDepartmentId: 2,
        active: false,
      });
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Category created");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("prefills an existing category and updates it", async () => {
    const user = userEvent.setup();
    const { onOpenChange } = renderDialog(CATEGORIES[0]);

    expect(screen.getByLabelText("Category Name")).toHaveValue("Hardware");
    expect(screen.getByLabelText("Description")).toHaveValue(
      "Laptops and monitors",
    );
    expect(screen.getByLabelText("Default Department")).toHaveValue("2");
    expect(screen.getByLabelText("Status")).toHaveValue("ACTIVE");

    await user.clear(screen.getByLabelText("Category Name"));
    await user.type(screen.getByLabelText("Category Name"), "Devices");
    await user.click(screen.getByRole("button", { name: "Save Category" }));

    await waitFor(() => {
      expect(mocks.updateCategory).toHaveBeenCalledWith(1, {
        name: "Devices",
        description: "Laptops and monitors",
        defaultDepartmentId: 2,
        active: true,
      });
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Category updated");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("warns before editing a category to inactive when tickets reference it", async () => {
    const user = userEvent.setup();
    renderDialog(CATEGORIES[0]);

    await user.selectOptions(screen.getByLabelText("Status"), "INACTIVE");

    const warning = screen.getByRole("status");
    expect(warning).toHaveTextContent(/2 tickets reference this category/i);
    expect(warning).toHaveTextContent(/historical tickets/i);
  });

  it("maps a backend duplicate-name error inline on the name field", async () => {
    const user = userEvent.setup();
    mocks.createCategory.mockRejectedValueOnce({
      status: 400,
      message: "Category already exists: Hardware",
      fieldErrors: {},
    });
    const { onOpenChange } = renderDialog();

    await user.type(screen.getByLabelText("Category Name"), "New Category");
    await user.click(screen.getByRole("button", { name: "Create Category" }));

    const error = await screen.findByText(
      "Category already exists: Hardware",
    );
    expect(error).toHaveAttribute("id", "category-name-error");
    expect(screen.getByLabelText("Category Name")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(
      screen.queryByRole("alert", { name: /Category already exists/i }),
    ).not.toBeInTheDocument();
    const form = error.closest("form") as HTMLElement;
    expect(
      within(form).queryByText("Category already exists: Hardware"),
    ).not.toBeNull();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });

  it("blocks a duplicate name on the client without calling the API", async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.type(screen.getByLabelText("Category Name"), " hardware ");
    await user.click(screen.getByRole("button", { name: "Create Category" }));

    expect(
      await screen.findByText("A category with this name already exists."),
    ).toHaveAttribute("id", "category-name-error");
    expect(mocks.createCategory).not.toHaveBeenCalled();
  });
});
