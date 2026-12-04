import { cleanup, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { useFittedStep } from "./useFittedStep";

afterEach(cleanup);

function Box({ fits, text }: { fits: (element: HTMLElement) => boolean; text: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useFittedStep(ref, fits, text);
  return (
    <div ref={ref} data-testid="box">
      {text}
    </div>
  );
}

describe("a box that steps its text down to fit", () => {
  it("keeps the normal size when the text fits", () => {
    render(<Box fits={() => true} text="Hi" />);
    expect(screen.getByTestId("box").dataset["fit"]).toBe("large");
  });

  it("steps down one size when the normal size does not fit", () => {
    render(<Box fits={(element) => element.dataset["fit"] === "medium"} text="A long message" />);
    expect(screen.getByTestId("box").dataset["fit"]).toBe("medium");
  });

  it("fits again when the text changes", () => {
    const fits = (element: HTMLElement) =>
      element.dataset["fit"] === "medium" || (element.textContent ?? "").length < 5;
    const { rerender } = render(<Box fits={fits} text="Hi" />);
    expect(screen.getByTestId("box").dataset["fit"]).toBe("large");
    rerender(<Box fits={fits} text="Hi there, friend" />);
    expect(screen.getByTestId("box").dataset["fit"]).toBe("medium");
    rerender(<Box fits={fits} text="Yes" />);
    expect(screen.getByTestId("box").dataset["fit"]).toBe("large");
  });
});
