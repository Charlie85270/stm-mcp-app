import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center font-ibm-mono font-semibold',
  {
    variants: {
      variant: {
        default:   'px-2.5 py-0.5 rounded-[20px] bg-elevated border border-wire text-muted text-11 tracking-[0.5px]',
        accent:    'px-2 py-0.5 rounded-[6px] bg-accent-dim border border-[rgba(0,212,170,0.2)] text-accent text-11',
        live:      'text-10 text-accent gap-1.5 tracking-[0.5px]',
        occupancy: 'px-2.5 py-0.5 rounded-[20px] text-11 tracking-[0.5px]',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

type BadgeProps = React.HTMLAttributes<HTMLSpanElement> &
  VariantProps<typeof badgeVariants>;

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant, className }))} {...props} />;
}

export { Badge, badgeVariants };
