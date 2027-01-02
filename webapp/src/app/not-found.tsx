import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 pt-24 text-center">
      <h1 className="text-3xl font-semibold">Page not found</h1>
      <p className="mt-3 text-muted-foreground">That address does not match anything on this site.</p>
      <Link href="/" className={buttonVariants({ className: "mt-6" })}>Go to the home page</Link>
    </div>
  );
}
