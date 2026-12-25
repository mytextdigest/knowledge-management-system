import { Fragment, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './Button';

const Modal = ({ 
  isOpen, 
  onClose, 
  children, 
  className,
  size = "default",
  closeOnOverlayClick = true,
  showCloseButton = true,
  ...props 
}) => {
  const sizeClasses = {
    sm: "max-w-md",
    default: "max-w-lg",
    lg: "max-w-2xl",
    xl: "max-w-4xl",
    full: "max-w-7xl"
  };

  const dialogRef = useRef(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);

  // Escape closes; keyboard focus moves into the dialog, stays there, and
  // goes back to where it was afterwards.
  useEffect(() => {
    if (!isOpen) return;
    const returnTo = document.activeElement;
    const focusable = () =>
      [...(dialogRef.current?.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      ) || [])];

    const handleKey = (e) => {
      if (e.key === 'Escape') closeRef.current();
      if (e.key !== 'Tab') return;
      const elements = focusable();
      if (!elements.length) return;
      const first = elements[0];
      const last = elements[elements.length - 1];
      // On <body> when the focused button has gone; a menu opened from the dialog is left alone.
      if (document.activeElement === document.body || document.activeElement === (e.shiftKey ? first : last)) {
        (e.shiftKey ? last : first).focus();
        e.preventDefault();
      }
    };

    document.addEventListener('keydown', handleKey);
    document.body.style.overflow = 'hidden';
    // An autoFocus field already has it.
    if (!dialogRef.current?.contains(document.activeElement)) focusable()[0]?.focus();

    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = 'unset';
      if (returnTo?.isConnected) returnTo.focus?.({ preventScroll: true });
    };
  }, [isOpen]);

  const handleOverlayClick = (e) => {
    if (closeOnOverlayClick && e.target === e.currentTarget) {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <Fragment>
          {/* Backdrop */}
          <motion.div
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleOverlayClick}
            aria-hidden="true"
          />

          {/* Modal */}
          <div
            ref={dialogRef}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
            aria-describedby="modal-description"
          >
            <motion.div
              className={cn(
                "relative w-full rounded-xl bg-white shadow-large",
                "dark:bg-gray-900 dark:border dark:border-gray-800",
                sizeClasses[size],
                className
              )}
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
              {...props}
            >
              {showCloseButton && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute right-4 top-4 z-10"
                  onClick={onClose}
                  aria-label="Close modal"
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
              {children}
            </motion.div>
          </div>
        </Fragment>
      )}
    </AnimatePresence>
  );
};

const ModalHeader = ({ className, children, ...props }) => (
  <div
    className={cn("flex flex-col space-y-1.5 p-6 pb-4", className)}
    {...props}
  >
    {children}
  </div>
);

const ModalTitle = ({ className, children, ...props }) => (
  <h2
    id="modal-title"
    className={cn(
      "text-lg font-semibold leading-none tracking-tight text-gray-900 dark:text-gray-100",
      className
    )}
    {...props}
  >
    {children}
  </h2>
);

const ModalDescription = ({ className, children, ...props }) => (
  <p
    id="modal-description"
    className={cn("text-sm text-gray-600 dark:text-gray-400", className)}
    {...props}
  >
    {children}
  </p>
);

const ModalContent = ({ className, children, ...props }) => (
  <div
    className={cn("p-6 pt-0", className)}
    {...props}
  >
    {children}
  </div>
);

const ModalFooter = ({ className, children, ...props }) => (
  <div
    className={cn("flex items-center justify-end space-x-2 p-6 pt-0", className)}
    {...props}
  >
    {children}
  </div>
);

export { Modal, ModalHeader, ModalTitle, ModalDescription, ModalContent, ModalFooter };
