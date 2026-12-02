import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cuePhoneChrome } from '../phone/phone-vote-utils';

/**
 * The compact reveal's More (2026-11-12). When a solo screen cannot fit its longer detail (a reveal's explanation and
 * sources, a close's later takeaways), SoloFit folds that detail away and this button shows in its place. It opens a
 * bottom sheet holding the same detail. The button only shows once SoloFit has folded (solo.css), so a screen that
 * fits keeps everything inline and never shows it.
 */
export const SoloMore: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const close = () => {
    cuePhoneChrome();
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (!open) return undefined;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel) return;
      const tabbable = Array.from(panel.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )).filter((element) => element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden');
      if (!tabbable.length) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = tabbable[0];
      const last = tabbable[tabbable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);
  return <>
    <button ref={triggerRef} type="button" className="solo-more-button" data-action="solo-more" aria-haspopup="dialog" aria-expanded={open}
      onClick={() => { cuePhoneChrome(); setOpen(true); }}>
      More<span className="sr-only">{`: ${title}`}</span>
    </button>
    {open && typeof document !== 'undefined' ? createPortal(
      <div className="solo-more-sheet" data-role="solo-more-sheet">
        <button type="button" className="solo-more-sheet__scrim" aria-label="Close" tabIndex={-1} onClick={close} />
        <section ref={panelRef} tabIndex={-1} className="solo-more-sheet__panel" role="dialog" aria-modal="true" aria-labelledby={titleId}>
          <header className="solo-more-sheet__header">
            <h2 id={titleId}>{title}</h2>
            <button ref={closeRef} type="button" className="solo-more-sheet__close" data-action="solo-more-close" aria-label="Close" onClick={close}>
              <X size={20} aria-hidden="true" />
            </button>
          </header>
          <div className="solo-more-sheet__body">{children}</div>
        </section>
      </div>,
      document.body,
    ) : null}
  </>;
};

export default SoloMore;
