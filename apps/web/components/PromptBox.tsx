"use client";

import { useState, type ReactNode } from "react";

type Props = {
  placeholder: string;
  onSubmit: (text: string) => void;
  autoFocus?: boolean;
  /** Extra controls shown beside the send button, such as Stop. */
  extra?: ReactNode;
  submitLabel?: string;
  /** Shown under the box, such as "Redirect" hints or errors. */
  footer?: ReactNode;
};

/** The rounded question box used on the home page, in an empty room and at the bottom of a room. */
export function PromptBox({ placeholder, onSubmit, autoFocus, extra, submitLabel = "Send", footer }: Props) {
  const [text, setText] = useState("");

  const submit = () => {
    const value = text.trim();
    if (!value) return;
    onSubmit(value);
    setText("");
  };

  return (
    <form
      className="prompt-box"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <textarea
        autoFocus={autoFocus}
        rows={1}
        value={text}
        placeholder={placeholder}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          // Enter sends; Shift+Enter adds a line; ignore Enter while an IME is composing.
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
        }}
      />
      <div className="prompt-actions">
        {footer && <span className="prompt-footer">{footer}</span>}
        {extra}
        <button type="submit" className="send" aria-label={submitLabel} title={submitLabel} disabled={!text.trim()}>
          ↑
        </button>
      </div>
    </form>
  );
}
