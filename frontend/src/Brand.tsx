import { Cloud } from "lucide-react";
export function Brand() {
  return (
    <strong className="flex items-center gap-2 text-2xl tracking-tight">
      <span className="logo">
        <Cloud strokeWidth={2.6} />
      </span>
      CloudBox
    </strong>
  );
}
