import Link from "next/link";
import { Card } from "./ui";

export function ComingSoon({ title, body, dot }: { title: string; body: string; dot?: boolean }) {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">{title}</h1>
      <Card className="flex flex-col items-center p-10 text-center">
        {dot && <span className="live-dot mb-6 inline-block h-4 w-4" />}
        <p className="font-display text-xl font-bold">Coming in the next phase</p>
        <p className="mt-2 max-w-sm text-sm text-muted">{body}</p>
        <Link href="/twins" className="mt-6 rounded-full bg-lime px-5 py-2.5 text-sm font-bold text-black">
          See your twins
        </Link>
      </Card>
    </div>
  );
}
