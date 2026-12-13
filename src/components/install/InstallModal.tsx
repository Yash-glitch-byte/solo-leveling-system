import React, { useEffect, useRef } from 'react';

interface InstallModalProps {
  isOpen: boolean;
  onClose: () => void;
  deferredPrompt: unknown;
  onNativeInstall: () => void;
}

export function InstallModal({ isOpen, onClose, deferredPrompt, onNativeInstall }: InstallModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (isOpen && element && !element.open) element.showModal();
    return () => element?.close();
  }, [isOpen]);

  const installed = window.matchMedia('(display-mode: standalone)').matches;
  return (
    <dialog ref={dialog} className="install-sheet" aria-labelledby="install-title" onCancel={onClose}>
      <img src="./icon-192.png" width="64" height="64" alt="" />
      <h2 id="install-title">System Reawaken</h2>
      {installed ? <p>You’re playing the installed app.</p> : <>
        <p>Keep your quests on your home screen and play offline after the first download.</p>
        {Boolean(deferredPrompt) ? <button className="hud-btn-primary" onClick={onNativeInstall}>Install app</button> : <>
          <p><strong>Android</strong> · Open this page in Chrome. In the menu, choose Install app or Add to Home screen.</p>
          <p><strong>iPhone</strong> · In Safari, tap Share, then Add to Home Screen.</p>
          <p><strong>Desktop</strong> · In Chrome or Edge, use the install option in the address bar or browser menu.</p>
        </>}
      </>}
      <button className="hud-btn-secondary" onClick={onClose}>Close</button>
    </dialog>
  );
}
