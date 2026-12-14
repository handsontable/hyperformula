import { resolveEditStartKey } from "../adapter/keyboard";
import { EventManager } from "../events";
import { nToComments } from "../kernel/commentTransform";
import { Lexer } from "../lexer";
import type { LexerOptions, LexerSeparators, ReferenceLimits, Token } from "../lexer/types";
import { CN } from "../theme/classNames";
import { createEl, createIcon } from "../ui/dom";
import { DEFAULT_PHRASES } from "../ui/phrases";
import { VisualOverlay } from "../ui/text/visualOverlay";
import type { IconsOptions, Phrases } from "../ui/types";

/**
 * Options for {@link FormulaBarCell}.
 *
 * @category Formula Bar
 */
export interface FormulaBarCellOptions {
  /** Function names used to color the idle formula view. */
  knownFunctions: ReadonlySet<string>;

  /**
   * Fires to start a bar-initiated edit: on a click on the idle view, or on Enter, F2 or a
   * printable key while it has focus. Focus alone does not fire it. A printable key passes its
   * character as `typed`.
   */
  onActivate: (typed?: string) => void;

  /**
   * Lexer separator overrides matching the engine's locale.
   *
   * @defaultValue the lexer defaults (`,` argument separator, `.` decimal separator)
   */
  separators?: Partial<LexerSeparators>;

  /**
   * The engine's `maxColumns` and `maxRows`. Text whose column or row is past them is not colored
   * as a reference in the idle view.
   *
   * @defaultValue HyperFormula's defaults (`maxColumns` 18,278, `maxRows` 40,000)
   */
  referenceLimits?: Partial<ReferenceLimits>;

  /** Host factories replacing the built-in icons; the cell renders the `function` icon. */
  icons?: IconsOptions;

  /**
   * Post-processes the lexed tokens before they render, the same step the editor's kernel
   * applies, so the idle view and the editor color references alike.
   */
  tokenPostProcess?: (tokens: Token[], text: string) => Token[];

  /**
   * Phrases for the cell's accessible name.
   *
   * @defaultValue {@link DEFAULT_PHRASES}
   */
  phrases?: Pick<Phrases, "formulaInput">;
}

/**
 * The bar's fx-icon + formula area: owns the idle read-only colored-formula view and the
 * `overlayMount` the shared editor attaches into while bar-hosted.
 *
 * @category Formula Bar
 */
export class FormulaBarCell {
  /** The cell's root element, appended into the bar container by {@link FormulaBar}. */
  readonly root: HTMLElement;
  private readonly events = new EventManager();
  private readonly lexer: Lexer;
  private readonly lexerOptions: Partial<LexerOptions>;
  private readonly tokenPostProcess: ((tokens: Token[], text: string) => Token[]) | undefined;
  private lastValue = "";
  private readonly idleOverlay: VisualOverlay;
  private readonly fxIcon: Element;
  private readonly bodyEl: HTMLElement;
  private readonly idleEl: HTMLElement;
  private readonly overlayEl: HTMLElement;

  constructor(options: FormulaBarCellOptions) {
    this.lexerOptions = { ...options.separators, ...options.referenceLimits };
    this.tokenPostProcess = options.tokenPostProcess;
    this.lexer = new Lexer(this.lexerOptions);
    this.root = createEl("div", { class: `${CN.formulaBarCell} ${CN.formulaBarCellFormula}` });
    this.fxIcon = createIcon("function", options.icons);
    this.fxIcon.classList.add(CN.formulaBarFxIcon);
    this.idleOverlay = new VisualOverlay({
      knownFunctions: options.knownFunctions,
      exposedToAccessibility: true,
    });
    this.idleEl = createEl("div", {
      class: CN.formulaBarIdle,
      tabindex: "0",
      role: "textbox",
      "aria-label": (options.phrases ?? DEFAULT_PHRASES).formulaInput,
    });
    this.idleEl.appendChild(this.idleOverlay.root);
    this.overlayEl = createEl("div", { class: CN.formulaBarOverlay });
    this.overlayEl.hidden = true;
    this.bodyEl = createEl("div", { class: CN.formulaBarBody });
    this.bodyEl.append(this.idleEl, this.overlayEl);
    this.root.append(this.fxIcon, this.bodyEl);

    const scope = this.events.createScope("formula-cell", { stopPropagation: true });

    scope.listen(this.idleEl, "mousedown", (event: MouseEvent) => event.preventDefault());
    scope.listen(this.idleEl, "click", () => options.onActivate());
    scope.listen(this.idleEl, "keydown", (event: KeyboardEvent) =>
      this.handleIdleKeyDown(event, options.onActivate),
    );
    scope.activate();
  }

  private handleIdleKeyDown(event: KeyboardEvent, onActivate: (typed?: string) => void): void {
    const intent = event.isComposing ? null : resolveEditStartKey(event);

    if (!intent) {
      return;
    }

    event.preventDefault();
    onActivate(intent.seed);
  }

  /** The mount the shared editor `attachTo`'s while the edit is bar-hosted. */
  get overlayMount(): HTMLElement {
    return this.overlayEl;
  }

  /**
   * Renders `text` (storage form) into the idle colored view via `nToComments`. No-ops while
   * the editor overlay is showing — the idle view sits behind it, so a mid-edit render would
   * be invisible work.
   */
  renderValue(text: string): void {
    this.lastValue = text;

    if (!this.overlayEl.hidden) {
      return;
    }

    const display = nToComments(text, this.lexerOptions);
    const lexed = this.lexer.tokenize(display);
    const tokens = this.tokenPostProcess ? this.tokenPostProcess(lexed, display) : lexed;

    this.idleEl.classList.toggle(CN.editorFormula, text.startsWith("="));
    this.idleOverlay.render(tokens, display);
  }

  /** Re-renders the last value passed to {@link FormulaBarCell.renderValue}. */
  refresh(): void {
    this.renderValue(this.lastValue);
  }

  /** Toggles between the editor overlay (`true`) and the idle view (`false`). */
  setOverlayVisible(visible: boolean): void {
    this.overlayEl.hidden = !visible;
    this.idleEl.setAttribute("tabindex", visible ? "-1" : "0");

    if (visible) {
      this.idleEl.setAttribute("aria-hidden", "true");
    } else {
      this.idleEl.removeAttribute("aria-hidden");
    }
  }

  /** Removes the cell from the DOM and disposes its listeners. */
  destroy(): void {
    this.events.disposeAll();
    this.root.remove();
  }
}
