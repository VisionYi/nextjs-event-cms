'use client';

import { createContext, useContext, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogClose } from './ui/dialog';
import { Button } from './ui/button';

const ErrorContext = createContext<((message: string) => void) | null>(null);

export function useReportError() {
  const context = useContext(ErrorContext);

  if (!context) throw new Error('缺少 ErrorDialogProvider');

  return context;
}

export function ErrorDialogProvider({ children }: { children: React.ReactNode }) {
  const [error, setError] = useState('');
  const previousFocus = useRef<HTMLElement | null>(null);

  function report(message: string) {
    previousFocus.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setError(message);
  }

  return (
    <ErrorContext.Provider value={report}>
      {children}
      <Dialog
        open={!!error}
        onOpenChange={(open) => {
          if (!open) setError('');
        }}
      >
        <DialogContent
          onCloseAutoFocus={(event) => {
            if (previousFocus.current?.isConnected) {
              event.preventDefault();
              previousFocus.current.focus();
            }
          }}
        >
          <DialogTitle className="api-error-dialog__title">發生錯誤</DialogTitle>
          <DialogDescription className="api-error-dialog__message">{error}</DialogDescription>
          <div className="api-error-dialog__actions">
            <DialogClose asChild>
              <Button variant="secondary">關閉</Button>
            </DialogClose>
          </div>
        </DialogContent>
      </Dialog>
    </ErrorContext.Provider>
  );
}
