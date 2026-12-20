import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  CategoryResponse,
  DepartmentResponse,
  TicketResponse,
} from "@/types/api";
import { CategoriesList } from "./categories-list";

const mocks = vi.hoisted(() => ({
  getCategories: vi.fn(),
  createCategory: vi.fn(),
  updateCategory: vi.fn(),
  updateCategoryStatus: vi.fn(),
  getAdminTickets: vi.fn(),
  getDepartments: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../api", () => ({
  getCategories: mocks.getCategories,
  createCategory: mocks.createCategory,
  updateCategory: mocks.updateCategory,
  updateCategoryStatus: mocks.updateCategoryStatus,
}));

vi.mock("@/features/admin-dashboard/api", () => ({
  getAdminTickets: mocks.getAdminTickets,
}));

vi.mock("@/features/admin-departments/api", () => ({
  getDepartments: mocks.getDepartments,
}));

vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

const CATEGORIES: CategoryResponse[] = [
  {
    id: 1,
    name: "Hardware",
    description: "Laptops and monitors",
    defaultDepartmentId: 2,
    defaultDepartmentName: "Engineering",
    active: true,
    createdAt: "2026-12-01T08:00:00.000Z",
  },
  {
    id: 2,
    name: "Legacy",
    description: "Retired systems",
    defaultDepartmentId: null,
    defaultDepartmentName: null,
    active: false,
    createdAt: "2026-11-01T08:00:00.000Z",
  },
  {
    id: 3,
    name: "Network",
    description: null,
    defaultDepartmentId: null,
    defaultDepartmentName: null,
    active: true,
    createdAt: "2026-12-05T08:00:00.000Z",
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

function ticket(id: number, categoryId: number | null): TicketResponse {
  return {
    id,
    ticketNumber: `SD-${1000 + id}`,
    title: `Ticket ${id}`,
    description: "Details",
    categoryId,
    categoryName: categoryId ? `Category ${categoryId}` : null,
    priority: "MEDIUM",
    status: "CLOSED",
    createdById: 7,
    createdByName: "Ada Lovelace",
    assignedToId: null,
    assignedToName: null,
    departmentId: 2,
    departmentName: "Engineering",
    resolutionNote: null,
    slaDueAt: null,
    slaStatus: "MET",
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-02T10:00:00.000Z",
    resolvedAt: null,
    closedAt: "2026-12-02T10:00:00.000Z",
  };
}

const TICKETS = [ticket(1, 1), ticket(2, 1), ticket(3, 2), ticket(4, null)];

function renderList() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <CategoriesList />
    </QueryClientProvider>,
  );
}

function categoriesTable() {
  return screen.getByRole("table", { name: "categories" });
}

function rowFor(name: string) {
  return within(categoriesTable()).getByText(name).closest("tr") as HTMLElement;
}

describe("CategoriesList", () => {
  let serverCategories: CategoryResponse[];

  beforeEach(() => {
    vi.resetAllMocks();
    serverCategories = CATEGORIES.map((category) => ({ ...category }));
    mocks.getCategories.mockImplementation(() =>
      Promise.resolve(serverCategories.map((category) => ({ ...category }))),
    );
    mocks.getAdminTickets.mockResolvedValue(TICKETS);
    mocks.getDepartments.mockResolvedValue(DEPARTMENTS);
    mocks.updateCategoryStatus.mockImplementation(
      (id: number, active: boolean) => {
        const index = serverCategories.findIndex((item) => item.id === id);
        serverCategories[index] = { ...serverCategories[index], active };
        return Promise.resolve({ ...serverCategories[index] });
      },
    );
  });

  it("renders summary cards, category columns, derived ticket counts and actions", async () => {
    renderList();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Categories" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Create Category" }),
    ).toBeInTheDocument();

    const summary = screen.getByRole("region", {
      name: "Category summary",
    });
    expect(within(summary).getByText("Total Categories")).toBeInTheDocument();
    expect(within(summary).getByText("Categorized Tickets")).toBeInTheDocument();

    const table = await screen.findByRole("table", { name: "categories" });
    for (const header of [
      "Category Name",
      "Description",
      "Number of Tickets",
      "Status",
      "Created Date",
      "Actions",
    ]) {
      expect(
        within(table).getByRole("columnheader", { name: header }),
      ).toBeInTheDocument();
    }

    const hardware = rowFor("Hardware");
    expect(within(hardware).getByText("2")).toBeInTheDocument();
    expect(within(hardware).getByText("Active")).toBeInTheDocument();
    expect(
      within(hardware).getByRole("link", {
        name: "View related tickets for Hardware",
      }),
    ).toHaveAttribute("href", "/admin/tickets?categoryId=1");
    expect(
      within(hardware).getByRole("button", { name: "Edit Hardware" }),
    ).toBeInTheDocument();
    expect(
      within(hardware).getByRole("button", { name: "Deactivate Hardware" }),
    ).toBeInTheDocument();

    expect(within(rowFor("Legacy")).getByText("Inactive")).toBeInTheDocument();
    expect(within(rowFor("Network")).getByText("0")).toBeInTheDocument();
  });

  it("warns about referencing tickets before deactivating and preserves historical tickets", async () => {
    const user = userEvent.setup();
    renderList();

    await screen.findByRole("table", { name: "categories" });
    await within(categoriesTable()).findByText("Hardware");
    await user.click(
      within(rowFor("Hardware")).getByRole("button", {
        name: "Deactivate Hardware",
      }),
    );

    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByRole("heading", { name: "Deactivate category?" }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/2 tickets reference this category/i),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/historical tickets/i),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Deactivate" }));

    await waitFor(() => {
      expect(mocks.updateCategoryStatus).toHaveBeenCalledWith(1, false);
      expect(within(rowFor("Hardware")).getByText("Inactive")).toBeInTheDocument();
    });
    expect(within(rowFor("Hardware")).getByText("2")).toBeInTheDocument();
    expect(mocks.toastSuccess).toHaveBeenCalled();
  });

  it("opens the create category dialog", async () => {
    const user = userEvent.setup();
    renderList();

    await screen.findByRole("table", { name: "categories" });
    await user.click(
      screen.getByRole("button", { name: "Create Category" }),
    );

    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByRole("heading", { name: "Create Category" }),
    ).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Category Name")).toBeInTheDocument();
  });

  it("shows an empty state when no categories exist", async () => {
    mocks.getCategories.mockResolvedValueOnce([]);
    renderList();

    expect(
      await screen.findByText("No categories yet"),
    ).toBeInTheDocument();
  });

  it("keeps category management available when ticket counts fail", async () => {
    mocks.getAdminTickets.mockRejectedValueOnce(new Error("Tickets down"));
    renderList();

    await screen.findByRole("heading", { level: 1, name: "Categories" });
    expect(await screen.findByRole("table", { name: "categories" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      /ticket counts could not be loaded/i,
    );
    expect(
      screen.getByRole("button", { name: "Create Category" }),
    ).toBeInTheDocument();
  });

  it("shows a full error state with retry when categories fail to load", async () => {
    mocks.getCategories.mockRejectedValueOnce(new Error("Categories down"));
    renderList();

    expect(
      await screen.findByRole("heading", {
        name: "Could not load categories",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Try again" }),
    ).toBeInTheDocument();
  });
});
