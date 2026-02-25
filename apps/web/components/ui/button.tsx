import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center whitespace-nowrap font-medium transition-all outline-none disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default: 'bg-elevated border border-wire text-dim hover:text-hi hover:border-wire-md',
        ghost:   'text-dim hover:text-hi hover:bg-hover',
        icon:    'bg-elevated border border-wire text-dim hover:text-hi hover:border-wire-md',
      },
      size: {
        default: 'h-9 px-3 py-2 text-13 rounded-lg',
        sm:      'h-7 px-2.5 text-xs rounded-lg',
        icon:    'h-7 w-7 rounded-lg',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants>;

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  ),
);
Button.displayName = 'Button';

export { Button, buttonVariants };
