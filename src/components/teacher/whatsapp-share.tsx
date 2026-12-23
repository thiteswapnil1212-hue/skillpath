"use client";

import { MessageCircle } from "lucide-react";
import { whatsappShareUrl } from "@/features/growth/helpers";

/**
 * "Share on WhatsApp" — opens WhatsApp with the message prefilled. The
 * teacher chooses the chat and presses send themselves; SkillPath does
 * not send anything and has no access to anyone's WhatsApp.
 */
export function WhatsAppShareButton({ text, label = "Share on WhatsApp" }: { text: string; label?: string }) {
  return (
    <a
      href={whatsappShareUrl(text)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${label} (opens WhatsApp with the message ready — you press send)`}
      className="inline-flex items-center gap-1.5 rounded-lg border border-[#35543a] px-3 py-2 text-xs font-semibold text-[#a9d9ad] transition hover:bg-[#14231a]"
    >
      <MessageCircle size={13} aria-hidden="true" />
      {label}
    </a>
  );
}
