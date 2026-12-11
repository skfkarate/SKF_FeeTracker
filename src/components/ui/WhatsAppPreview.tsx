import { Fragment } from "react";

/** Show supported emphasis as React text while preserving the original message for copying. */
export default function WhatsAppPreview({ message }: { message: string }) {
  const parts = message.split(/(`{3}[\s\S]*?`{3}|\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/g);
  return parts.map((part, index) => {
    if (part.length >= 6 && part.startsWith("```") && part.endsWith("```")) return <code key={index}>{part.slice(3, -3)}</code>;
    if (part.length > 2 && part.startsWith("*") && part.endsWith("*")) return <strong key={index}>{part.slice(1, -1)}</strong>;
    if (part.length > 2 && part.startsWith("_") && part.endsWith("_")) return <em key={index}>{part.slice(1, -1)}</em>;
    if (part.length > 2 && part.startsWith("~") && part.endsWith("~")) return <s key={index}>{part.slice(1, -1)}</s>;
    return <Fragment key={index}>{part}</Fragment>;
  });
}
