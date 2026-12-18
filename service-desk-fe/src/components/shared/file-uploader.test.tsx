import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FileUploader } from "./file-uploader";

function makeFile(name: string, type: string, content = "content"): File {
  return new File([content], name, { type });
}

describe("FileUploader", () => {
  it("accepts a valid file and reports it", async () => {
    const user = userEvent.setup();
    const onFilesChange = vi.fn();
    render(
      <FileUploader
        accept={[".pdf", "image/*"]}
        maxSizeMb={1}
        onFilesChange={onFilesChange}
      />,
    );

    const file = makeFile("screenshot.png", "image/png");
    await user.upload(screen.getByLabelText("Upload files"), file);

    expect(screen.getByText("screenshot.png")).toBeInTheDocument();
    expect(onFilesChange).toHaveBeenCalledWith([file]);
  });

  it("rejects unsupported file types", () => {
    render(<FileUploader accept={[".pdf"]} maxSizeMb={1} />);

    fireEvent.drop(screen.getByTestId("file-dropzone"), {
      dataTransfer: {
        files: [makeFile("malware.exe", "application/x-msdownload")],
      },
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "malware.exe is not an allowed file type.",
    );
    expect(screen.queryByText("malware.exe", { selector: "li *" })).toBeNull();
  });

  it("rejects files that exceed the size limit", async () => {
    const user = userEvent.setup();
    render(<FileUploader accept={[".pdf"]} maxSizeMb={0.001} />);

    await user.upload(
      screen.getByLabelText("Upload files"),
      makeFile("large.pdf", "application/pdf", "x".repeat(2000)),
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "large.pdf exceeds the 0.001 MB limit.",
    );
  });

  it("removes an attached file", async () => {
    const user = userEvent.setup();
    const onFilesChange = vi.fn();
    render(
      <FileUploader accept={[".pdf"]} maxSizeMb={1} onFilesChange={onFilesChange} />,
    );

    const file = makeFile("notes.pdf", "application/pdf");
    await user.upload(screen.getByLabelText("Upload files"), file);
    await user.click(screen.getByRole("button", { name: "Remove notes.pdf" }));

    expect(screen.queryByText("notes.pdf")).not.toBeInTheDocument();
    expect(onFilesChange).toHaveBeenLastCalledWith([]);
  });

  it("shows upload progress when supplied", async () => {
    const user = userEvent.setup();
    render(
      <FileUploader
        accept={[".pdf"]}
        maxSizeMb={1}
        progress={{ "notes.pdf": 42 }}
      />,
    );

    await user.upload(
      screen.getByLabelText("Upload files"),
      makeFile("notes.pdf", "application/pdf"),
    );

    expect(
      screen.getByRole("progressbar", { name: "Uploading notes.pdf" }),
    ).toHaveAttribute("aria-valuenow", "42");
  });
});
