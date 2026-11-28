import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import LuckyPatchPage from "../page";
import { translationEngine } from "@/app/translation-engine";
import type { Meadow } from "../meadow";

jest.mock("@/app/components/common/GameShell", () => {
  return function MockGameShell({
    title,
    description,
    children,
  }: {
    title: string;
    description: string;
    children: React.ReactNode;
  }) {
    return (
      <div data-testid="game-shell">
        <h1>{title}</h1>
        <p>{description}</p>
        {children}
      </div>
    );
  };
});

jest.mock("next/font/google", () => ({
  Jua: () => ({ variable: "font-jua" }),
  Gowun_Dodum: () => ({ variable: "font-gowun" }),
  Nunito: () => ({ variable: "font-nunito" }),
}));

/*
 * jsdom has no Canvas 2D, Path2D, DOMMatrix, PointerEvent or ResizeObserver, so
 * minimal stand-ins are installed. `pointInPath` decides what hit-testing sees.
 */
class FakeMatrix {
  translateSelf() {
    return this;
  }
  rotateSelf() {
    return this;
  }
  scaleSelf() {
    return this;
  }
  rotate() {
    return new FakeMatrix();
  }
}
class FakePath2D {
  addPath() {}
}
class FakePointerEvent extends MouseEvent {
  isPrimary: boolean;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.isPrimary = init.isPrimary ?? false;
  }
}
class FakeResizeObserver {
  observe() {}
  disconnect() {}
}

let pointInPath: (path: unknown) => boolean = () => false;
const fakeContext = new Proxy(
  {},
  {
    get: (_target, prop) =>
      prop === "isPointInPath" ? (path: unknown) => pointInPath(path) : () => {},
    set: () => true,
  },
);

const SIZE = { width: 400, height: 300 };
const originalFetch = globalThis.fetch;

beforeAll(() => {
  Object.assign(globalThis, {
    DOMMatrix: FakeMatrix,
    Path2D: FakePath2D,
    PointerEvent: FakePointerEvent,
    ResizeObserver: FakeResizeObserver,
  });
  jest
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockImplementation(() => fakeContext as unknown as CanvasRenderingContext2D);
  jest.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    () =>
      ({
        left: 0,
        top: 0,
        x: 0,
        y: 0,
        right: SIZE.width,
        bottom: SIZE.height,
        ...SIZE,
        toJSON: () => ({}),
      }) as DOMRect,
  );
  jest.spyOn(console, "info").mockImplementation(() => {});
  globalThis.fetch = jest.fn().mockResolvedValue({ ok: false, status: 404 }) as unknown as typeof fetch;
});

afterAll(() => {
  globalThis.fetch = originalFetch;
  jest.restoreAllMocks();
});

beforeEach(() => {
  pointInPath = () => false;
});

function currentMeadow(): Meadow {
  const hook = (window as unknown as { __luckyPatch: { meadow: Meadow } }).__luckyPatch;
  return hook.meadow;
}

function tap(x: number, y: number) {
  fireEvent.pointerDown(screen.getByLabelText(/meadow of three-leaf clovers/i), {
    clientX: x,
    clientY: y,
    isPrimary: true,
  });
}

describe("Lucky Patch page", () => {
  it("shows the title and the ready card", () => {
    render(<LuckyPatchPage />);
    expect(screen.getByRole("heading", { level: 1, name: "Lucky Patch" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Find the lucky clover" })).toBeInTheDocument();
    expect(screen.getByText("No record yet")).toBeInTheDocument();
    expect(screen.getByText("00:00.00")).toBeInTheDocument();
  });

  it("shows a saved best time", () => {
    localStorage.setItem("lucky-patch:best-ms", "12470");
    render(<LuckyPatchPage />);
    expect(screen.getByText("Best: 00:12.47")).toBeInTheDocument();
  });

  it("hides the card when a round starts", async () => {
    render(<LuckyPatchPage />);
    await userEvent.click(screen.getByRole("button", { name: "Start" }));
    expect(screen.queryByRole("button", { name: "Start" })).not.toBeInTheDocument();
    expect(currentMeadow().luckyIndex).toBeGreaterThanOrEqual(0);
  });

  it("wins when the four-leaf clover is tapped", async () => {
    render(<LuckyPatchPage />);
    await userEvent.click(screen.getByRole("button", { name: "Start" }));
    const m = currentMeadow();
    const lucky = m.clovers[m.luckyIndex];
    pointInPath = (path) => path === lucky.path;

    act(() => tap(lucky.x, lucky.y));

    expect(screen.getByRole("heading", { name: "Found it!" })).toBeInTheDocument();
    expect(screen.getByText("New best!")).toBeInTheDocument();
    expect(localStorage.getItem("lucky-patch:best-ms")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Play again" })).toBeInTheDocument();
  });

  it("loses when another clover is tapped", async () => {
    render(<LuckyPatchPage />);
    await userEvent.click(screen.getByRole("button", { name: "Start" }));
    const m = currentMeadow();
    const index = m.luckyIndex === 0 ? 1 : 0;
    const other = m.clovers[index];
    pointInPath = (path) => path === other.path;

    act(() => tap(other.x, other.y));

    expect(screen.getByRole("heading", { name: "So close!" })).toBeInTheDocument();
    expect(localStorage.getItem("lucky-patch:best-ms")).toBeNull();
  });

  it("ignores taps on bare ground", async () => {
    render(<LuckyPatchPage />);
    await userEvent.click(screen.getByRole("button", { name: "Start" }));

    act(() => tap(10, 10));

    expect(screen.queryByRole("heading", { name: "So close!" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Found it!" })).not.toBeInTheDocument();
  });

  it("toggles and remembers the mute setting", async () => {
    render(<LuckyPatchPage />);
    await userEvent.click(screen.getByRole("button", { name: "Mute music" }));
    const button = screen.getByRole("button", { name: "Unmute music" });
    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(localStorage.getItem("lucky-patch:muted")).toBe("1");
  });

  it("follows the library language", () => {
    act(() => translationEngine.changeLanguage("ko"));
    render(<LuckyPatchPage />);
    expect(screen.getByRole("heading", { name: "네잎클로버 찾기" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "시작" })).toBeInTheDocument();
    expect(screen.getByTestId("lucky-patch")).toHaveAttribute("lang", "ko");
  });
});
