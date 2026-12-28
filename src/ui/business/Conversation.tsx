import { formatDateTime, stateLabel } from "@/src/ui/format";
import type { Outputs } from "@/src/ui/trpc";

type Message = Outputs["business"]["get"]["messages"][number];

const AUTHORS = {
  CLIENT: "Client",
  AGENT: "Agent",
  OWNER: "You",
  SYSTEM: "System",
} as const;

/** Which of the templates sent again this was. */
const PURPOSES = { FIRST: "", FOLLOW_UP: " · Follow-up", RESUME: " · Resume" };

export function Conversation({ messages }: { messages: Message[] }) {
  if (messages.length === 0) {
    return <p className="text-sm text-soft">No messages yet.</p>;
  }
  return (
    <ol className="grid gap-3">
      {messages.map((message) => (
        <li
          key={message.id}
          className={`grid max-w-[85%] min-w-0 gap-1 ${message.direction === "OUT" ? "justify-self-end text-right" : "justify-self-start"}`}
        >
          <p
            className={`rounded-xl px-3 py-2 text-left text-sm wrap-anywhere whitespace-pre-wrap ${message.direction === "OUT" ? "bg-ink text-white" : "bg-paper"}`}
          >
            {message.kind === "IMAGE" ? `[Photo] ${message.body}` : message.body}
          </p>
          <span className="text-[11px] text-soft">
            {AUTHORS[message.author]} · {formatDateTime(message.createdAt)}
            {message.purpose ? PURPOSES[message.purpose] : ""}
            {message.status === "FAILED" || message.status === "SENDING"
              ? ` · ${stateLabel(message.status)}`
              : ""}
          </span>
        </li>
      ))}
    </ol>
  );
}
