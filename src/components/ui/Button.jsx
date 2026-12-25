import { forwardRef } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';

const buttonVariants = {
  // Base styles
  base: "inline-flex items-center justify-center whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
  
  // Variants
  variants: {
    default: "bg-primary-600 font-semibold text-white hover:bg-primary-700 active:bg-primary-800",
    destructive: "bg-error-600 text-white hover:bg-error-700 active:bg-error-800",
    outline: "border border-gray-200 bg-white text-gray-900 hover:bg-gray-50 active:bg-gray-100 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700",
    secondary: "bg-primary-50 font-semibold text-primary-600 hover:bg-primary-100 active:bg-primary-200 dark:bg-primary-950/40 dark:text-primary-300 dark:hover:bg-primary-950/70",
    ghost: "text-gray-700 hover:bg-gray-100 active:bg-gray-200 dark:text-gray-200 dark:hover:bg-gray-800",
    link: "text-primary-600 underline-offset-4 hover:underline hover:text-primary-700",
    success: "bg-success-600 text-white hover:bg-success-700 active:bg-success-800",
    warning: "bg-warning-600 text-white hover:bg-warning-700 active:bg-warning-800",
  },
  
  // Sizes
  sizes: {
    sm: "h-8 rounded-md px-3 text-label",
    default: "h-10 px-4 py-2",
    lg: "h-12 px-6 text-base",
    xl: "h-14 px-8 text-lg",
    icon: "h-10 w-10",
  }
};

const Button = forwardRef(({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  loading = false,
  disabled = false,
  children,
  'aria-label': ariaLabel,
  ...props
}, ref) => {
  const isDisabled = disabled || loading;

  const buttonClasses = cn(
    buttonVariants.base,
    buttonVariants.variants[variant],
    buttonVariants.sizes[size],
    className
  );

  const buttonContent = (
    <>
      {loading && (
        <motion.div
          className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          aria-hidden="true"
        />
      )}
      {children}
    </>
  );

  return (
    <motion.button
      className={buttonClasses}
      ref={ref}
      disabled={isDisabled}
      aria-disabled={isDisabled}
      aria-label={ariaLabel || (loading ? 'Loading...' : undefined)}
      whileHover={!isDisabled ? { scale: 1.02 } : {}}
      whileTap={!isDisabled ? { scale: 0.98 } : {}}
      transition={{ type: "spring", stiffness: 400, damping: 17 }}
      {...props}
    >
      {buttonContent}
    </motion.button>
  );
});

Button.displayName = "Button";

export { Button, buttonVariants };
