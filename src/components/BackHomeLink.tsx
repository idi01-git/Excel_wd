import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export default function BackHomeLink() {
  return (
    <Link
      href="/"
      className="group/back mb-3 flex min-h-11 w-fit items-center gap-2.5 rounded-full text-[13px] font-medium text-neutral-600 transition-colors hover:text-black focus-visible:outline-offset-4 md:mb-5 dark:text-neutral-400 dark:hover:text-white"
    >
      <span className="grid size-8 place-items-center rounded-full border border-neutral-200 transition-colors group-hover/back:border-neutral-400 dark:border-neutral-800 dark:group-hover/back:border-neutral-500">
        <ArrowLeft aria-hidden="true" size={16} strokeWidth={1.75} className="motion-safe:transition-transform motion-safe:group-hover/back:-translate-x-0.5" />
      </span>
      Back to home
    </Link>
  );
}
