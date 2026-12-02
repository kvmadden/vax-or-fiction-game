import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { Check, Palette } from "lucide-react";
import { tapUi } from "../engine/audio-cues";
import { crossfade } from "../ui/view-transition";
import { useHostLook } from "./host-look";
import { LOOKS, type LookId } from "./look";
import { LookThumb } from "./LookThumb";
import { preloadLookStyles } from "./LookRoot";

/**
 * The landing screen's look control (2026-11-12). A quiet round button beside the music toggle opens a small sheet of
 * the four looks, each a still of that look's real stage with its name. A tap applies the look at once with a soft
 * crossfade where the browser has View Transitions and motion is allowed, and this device remembers it: the same pick
 * the host's setup Look screen writes, so it carries into solo play, the site pages, hosting and a phone's join screen.
 * The sheet is a native modal dialog, so focus stays inside it and Escape or a tap outside closes it.
 */
export const LandingLookPicker: React.FC = React.memo(() => {
  const id = useId();
  const look = useHostLook((state) => state.look);
  const pick = useHostLook((state) => state.pick);
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      // The drawn looks' stylesheets start loading as the sheet opens, so a tap a moment later switches in one step.
      preloadLookStyles();
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const choose = useCallback((next: LookId) => {
    tapUi();
    if (next === look) return;
    crossfade(() => pick(next));
  }, [look, pick]);

  return (
    <>
      <button
        type="button"
        className="entry-look-toggle"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Look"
        title="Look"
        data-role="entry-look-toggle"
        onClick={() => { tapUi(); setOpen(true); }}
      >
        <Palette aria-hidden="true" />
      </button>
      <dialog
        ref={dialogRef}
        className="entry-look-sheet"
        aria-labelledby={`${id}-title`}
        data-role="entry-look-sheet"
        onClose={() => setOpen(false)}
        onClick={(event) => { if (event.target === event.currentTarget) setOpen(false); }}
      >
        {/* The sheet's contents, and so its four stills, load only once it opens, so the calm landing fetches no images. */}
        {open ? <div className="entry-look-sheet__panel">
          <h2 className="entry-look-sheet__title" id={`${id}-title`}>Look</h2>
          <div className="entry-look-sheet__grid" role="radiogroup" aria-labelledby={`${id}-title`}>
            {LOOKS.map((info) => (
              <label key={info.id} className="entry-look-option" data-look-option={info.id}>
                <input type="radio" name={`${id}-look`} value={info.id} checked={info.id === look} onChange={() => choose(info.id)} />
                <LookThumb look={info.id} />
                <span className="entry-look-option__check" aria-hidden="true"><Check /></span>
                <span className="entry-look-option__name">{info.label}</span>
              </label>
            ))}
          </div>
          <button type="button" className="entry-look-sheet__done" onClick={() => { tapUi(); setOpen(false); }}>Done</button>
        </div> : null}
      </dialog>
    </>
  );
});

LandingLookPicker.displayName = "LandingLookPicker";

export default LandingLookPicker;
