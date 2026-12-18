import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CommentInput } from "./comment-input";

describe("CommentInput", () => {
  it("disables submit until there is content", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<CommentInput onSubmit={onSubmit} />);

    const submit = screen.getByRole("button", { name: "Add comment" });
    expect(submit).toBeDisabled();

    await user.type(
      screen.getByRole("textbox", { name: "Comment" }),
      "Looking into it.",
    );
    expect(submit).toBeEnabled();

    await user.click(submit);
    expect(onSubmit).toHaveBeenCalledWith({
      body: "Looking into it.",
      attachments: [],
    });
  });

  it("clears the editor after a successful submit", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<CommentInput onSubmit={onSubmit} />);

    const editor = screen.getByRole("textbox", { name: "Comment" });
    await user.type(editor, "Thanks for the update");
    await user.click(screen.getByRole("button", { name: "Add comment" }));

    expect(editor).toHaveValue("");
  });

  it("keeps the text when submit fails", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockRejectedValue(new Error("Network down"));
    render(<CommentInput onSubmit={onSubmit} />);

    const editor = screen.getByRole("textbox", { name: "Comment" });
    await user.type(editor, "Please retry");
    await user.click(screen.getByRole("button", { name: "Add comment" }));

    expect(editor).toHaveValue("Please retry");
    expect(await screen.findByRole("alert")).toHaveTextContent("Network down");
  });

  it("includes selected attachments", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<CommentInput onSubmit={onSubmit} />);

    const file = new File(["log"], "server.log", { type: "text/plain" });
    await user.upload(screen.getByLabelText("Attach files"), file);
    expect(screen.getByText("server.log")).toBeInTheDocument();

    await user.type(screen.getByRole("textbox", { name: "Comment" }), "Logs");
    await user.click(screen.getByRole("button", { name: "Add comment" }));

    expect(onSubmit).toHaveBeenCalledWith({
      body: "Logs",
      attachments: [file],
    });
  });

  it("submits with Ctrl+Enter", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<CommentInput onSubmit={onSubmit} />);

    const editor = screen.getByRole("textbox", { name: "Comment" });
    await user.type(editor, "Quick reply{Control>}{Enter}{/Control}");

    expect(onSubmit).toHaveBeenCalledWith({
      body: "Quick reply",
      attachments: [],
    });
  });
});
