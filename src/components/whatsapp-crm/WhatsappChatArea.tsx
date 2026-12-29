import { useState, useRef, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  Send,
  ExternalLink,
  PhoneOff,
  FileText,
  CheckCheck,
  Check,
  Clock,
  Download,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { openWhatsappToContact } from "@/lib/whatsapp";
import type { WhatsappConversation, WhatsappMessage } from "./types";
import { getOfficialWhatsappNumber } from "./device-session";
import { DEMO_COMPANY_NAME, isDemoModeClient } from "@/lib/demo/brand";

interface WhatsappChatAreaProps {
  conversation: WhatsappConversation;
  messages: WhatsappMessage[];
  onSendMessage: (text: string) => void;
  onOpenStonePicker: () => void;
  onAttachCatalogPdf: (
    type?:
      | "stone"
      | "stone_murals"
      | "stone_sculptures"
      | "stone_basins"
      | "stone_veneer"
      | "clay_veneers"
      | "glass_bricks"
      | "hollow_glass_bricks"
      | "pebbles"
      | "stonecrete"
      | "semi_precious_inlay",
  ) => void;
  insertedText?: string;
}

function getWhatsappTemplates(isDemo: boolean) {
  const company = isDemo ? DEMO_COMPANY_NAME : "Stone Tech";
  return [
    {
      title: "Intro & 2026 Stone Catalog",
      text: `Namaste! Thank you for reaching out to ${company} — Architectural Stone Atelier. We specialize in natural stone wall claddings, bespoke CNC panels, and Italian marble surfaces. You can download our latest 2026 Architectural Catalog here:\nhttps://stonetech.in/catalogues/StoneTech_NaturalStone_WallCl_Options_26-27.pdf\n\nHow may we assist your project today?`,
    },
    {
      title: "Flexible Stone Veneer 2026 Catalog",
      text: `Namaste! ${company} Atelier presents our 2026 Ultra-Thin Flexible Natural Stone Veneer Architectural Collection (106 Pages, 98 Master Patterns) across Slate, Sandstone, Marble, and Limestone. Engineered with 100% natural stone face and reinforced fiberglass resin backing (~1.5 kg/m²).\n\nDownload our complete architectural catalog in your preferred language:\n• English: https://stonetech.in/catalogues/StoneTech_Stone_Veneer_Catalogue_English.pdf\n• हिंदी: https://stonetech.in/catalogues/StoneTech_Stone_Veneer_Catalogue_Hindi.pdf\n• ગુજરાતી: https://stonetech.in/catalogues/StoneTech_Stone_Veneer_Catalogue_Gujarati.pdf\n\nWould you like sample swatches or project pricing for your curved walls, facades, or furniture?`,
    },
    {
      title: "Solid Glass Bricks 2026 Catalog",
      text: `Namaste! ${company} Atelier presents our 2026 Solid Glass Bricks Architectural Collection for luminous partitions, counter features, and facade accents. Download our complete 34-page architectural catalog:\nhttps://stonetech.in/catalogues/StoneTech_Solid_Glass_Bricks_Catalogue_2026.pdf\n\nWould you like sample bricks or technical installation details for your project?`,
    },
    {
      title: "Hollow Glass Bricks 2026 Catalog",
      text: `Namaste! ${company} Atelier presents our 2026 Hollow & Architectural Glass Bricks Collection (49 Pages) featuring Clear and In-Color acoustic & thermal series with VetroKwik™ dry-interlocking system. Download our complete architectural catalog:\nhttps://stonetech.in/catalogues/StoneTech_Glass_Bricks_Catalogue_2026.pdf\n\nWould you like project pricing or technical specs for your wall dimensions?`,
    },
    {
      title: "Quarry & Atelier Experience Visit",
      text: `Namaste! We would love to host you and your team at our ${isDemo ? "Prahlad Nagar Atelier" : "Ahmedabad Stone Atelier and Experience Centre"} to review live full-scale mockup panels and natural textures. What day this week works best for a visit?`,
    },
    {
      title: "Quotation Follow-up",
      text: "Namaste! Just checking in regarding the quotation we prepared for your stone requirement. Have you had a chance to review the specifications and quantities? Happy to adjust finishes or stone types as per your design intent.",
    },
    {
      title: "Payment / Statement Reminder",
      text: `Namaste! Sharing your verified account statement from ${company}. Please review the pending ledger balance. Kindly let us know once the transfer is processed so our accounts team can share the official tax receipt.`,
    },
  ];
}

export function WhatsappChatArea({
  conversation,
  messages,
  onSendMessage,
  onOpenStonePicker,
  onAttachCatalogPdf,
  insertedText,
}: WhatsappChatAreaProps) {
  const { t } = useTranslation();
  const [inputText, setInputText] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Sync external text insertions (e.g. from quote or stone picker)
  useEffect(() => {
    if (insertedText) {
      setInputText((prev) => (prev ? `${prev}\n\n${insertedText}` : insertedText));
    }
  }, [insertedText]);

  // Scroll to bottom on new message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = () => {
    if (!inputText.trim()) return;
    onSendMessage(inputText.trim());
    setInputText("");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-50/50 dark:bg-slate-950/20">
      {/* 1. Chat Header */}
      <div className="p-3 border-b bg-background flex items-center justify-between gap-2 shadow-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-9 w-9 rounded-full bg-[#e0f1f5] text-[#015474] dark:bg-[#015474]/30 dark:text-[#67e8f9] font-bold text-xs flex items-center justify-center shrink-0 border border-[#c9d1d4] dark:border-[#00597b]">
            {conversation.contactName.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h3 className="font-semibold text-xs text-foreground truncate flex items-center gap-1.5">
              <span>{conversation.contactName}</span>
              {conversation.companyName && (
                <span className="text-[11px] text-muted-foreground font-normal">
                  ({conversation.companyName})
                </span>
              )}
            </h3>
            <p className="text-[11px] text-muted-foreground font-mono truncate">
              {conversation.phone}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10.5px] font-medium bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700"
            title="VoIP calls are suppressed in STOS. Communication is chat and media only."
          >
            <PhoneOff className="h-3 w-3 text-slate-500" />
            <span className="hidden sm:inline">Chat Only (Calls Suppressed)</span>
          </span>

          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs gap-1 border-[#c9d1d4] dark:border-[#00597b] text-[#015474] hover:bg-[#e0f1f5] dark:text-[#67e8f9] dark:hover:bg-[#015474]/40 cursor-pointer"
            onClick={() => {
              openWhatsappToContact(conversation.phone, inputText.trim(), null, { mode: "web" });
              toast.success(`Opening WhatsApp Web for ${conversation.contactName}...`);
            }}
            title={`Launch WhatsApp Web (${getOfficialWhatsappNumber()})`}
          >
            <ExternalLink className="h-3 w-3" /> Open in WhatsApp Web
          </Button>
        </div>
      </div>

      {/* 2. Message History Stream */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.map((msg) => {
          const isMe = msg.sender === "team";

          return (
            <div key={msg.id} className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}>
              <div
                className={`max-w-[80%] sm:max-w-[70%] rounded-2xl px-3.5 py-2 text-xs shadow-xs ${
                  isMe
                    ? "bg-[#015474] text-white dark:bg-[#00597b] rounded-br-xs"
                    : "bg-white text-foreground border border-[#c9d1d4] dark:bg-slate-900 dark:border-slate-800 rounded-bl-xs"
                }`}
              >
                {/* Text Content */}
                <p className="whitespace-pre-line leading-relaxed">{msg.text}</p>

                {/* Optional Attachment Card */}
                {msg.attachment && (
                  <div
                    className={`mt-2 p-2 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                      isMe
                        ? "bg-[#00597b]/60 border-[#006788]/60 text-white"
                        : "bg-muted border-border text-foreground"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="h-4 w-4 shrink-0 text-amber-300" />
                      <div className="min-w-0">
                        <p className="font-medium truncate">{msg.attachment.title}</p>
                        <span className="text-[10px] opacity-80">
                          {msg.attachment.type.toUpperCase()} · Verified STOS File
                        </span>
                      </div>
                    </div>
                    <Button size="icon" variant="ghost" className="h-6 w-6 shrink-0" asChild>
                      <a href={msg.attachment.url} target="_blank" rel="noreferrer" download>
                        <Download className="h-3.5 w-3.5" />
                      </a>
                    </Button>
                  </div>
                )}

                {/* Footer: Timestamp and Status Receipt */}
                <div
                  className={`flex items-center justify-end gap-1 mt-1 text-[9px] ${
                    isMe ? "text-[#e0f1f5]/85" : "text-muted-foreground"
                  }`}
                >
                  <span>{msg.timestamp}</span>
                  {isMe && (
                    <span>
                      {msg.status === "read" ? (
                        <CheckCheck className="h-3 w-3 text-cyan-300 inline" />
                      ) : msg.status === "delivered" ? (
                        <CheckCheck className="h-3 w-3 inline" />
                      ) : msg.status === "sent" ? (
                        <Check className="h-3 w-3 inline" />
                      ) : (
                        <Clock className="h-3 w-3 inline" />
                      )}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* 3. Composer Toolbar & Input Area */}
      <div className="p-3 border-t bg-background space-y-2">
        {/* Quick actions strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto text-xs pb-1">
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px] gap-1 text-amber-700 dark:text-amber-400 border-amber-500/40"
            onClick={onOpenStonePicker}
          >
            {t("communication.insertStoneSpecs", "Insert Stone Specs")}
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-[11px] gap-1 text-[#015474] dark:text-[#67e8f9] border-[#c9d1d4] dark:border-[#00597b] hover:bg-[#e0f1f5]"
              >
                <FileText className="h-3.5 w-3.5" />{" "}
                {t("communication.shareCatalogPdf", "Share Catalog PDF")}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-72">
              <DropdownMenuItem onClick={() => onAttachCatalogPdf("stone")}>
                <div className="flex flex-col">
                  <span className="font-medium text-xs">🏛️ Natural Stone & Wall Cladding</span>
                  <span className="text-[10px] text-muted-foreground">
                    71 Pages · Sandstone, Mint, CNC Reliefs
                  </span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onAttachCatalogPdf("stone_veneer")}>
                <div className="flex flex-col">
                  <span className="font-medium text-xs">🌿 Flexible Stone Veneer 2026</span>
                  <span className="text-[10px] text-muted-foreground">
                    106 Pages · 98 Patterns · Slate, Sandstone, Marble
                  </span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onAttachCatalogPdf("glass_bricks")}>
                <div className="flex flex-col">
                  <span className="font-medium text-xs">💎 Solid Glass Bricks 2026</span>
                  <span className="text-[10px] text-muted-foreground">
                    34 Pages · Super Clear, Bubble, Wave, Rock
                  </span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onAttachCatalogPdf("hollow_glass_bricks")}>
                <div className="flex flex-col">
                  <span className="font-medium text-xs">🧱 Hollow Glass Bricks 2026</span>
                  <span className="text-[10px] text-muted-foreground">
                    49 Pages · Clear &amp; In-Color · VetroKwik™ System
                  </span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onAttachCatalogPdf("stone_murals")}>
                <div className="flex flex-col">
                  <span className="font-medium text-xs">🎨 Stone Murals Collection</span>
                  <span className="text-[10px] text-muted-foreground">
                    115 Designs · 3D Reliefs (EN / HI / GU)
                  </span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onAttachCatalogPdf("stone_sculptures")}>
                <div className="flex flex-col">
                  <span className="font-medium text-xs">🗿 Stone Sculptures &amp; Articles</span>
                  <span className="text-[10px] text-muted-foreground">
                    Hand-Carved Idols &amp; Decor (EN / HI / GU)
                  </span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onAttachCatalogPdf("stone_basins")}>
                <div className="flex flex-col">
                  <span className="font-medium text-xs">🪨 Natural Stone Basins</span>
                  <span className="text-[10px] text-muted-foreground">
                    Monolithic Vanity &amp; Pedestal Sinks (EN / HI / GU)
                  </span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onAttachCatalogPdf("clay_veneers")}>
                <div className="flex flex-col">
                  <span className="font-medium text-xs">🏺 Flexible Clay Veneers 2026</span>
                  <span className="text-[10px] text-muted-foreground">
                    Punch Traventino, Slat &amp; Textures (EN / HI / GU)
                  </span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onAttachCatalogPdf("pebbles")}>
                <div className="flex flex-col">
                  <span className="font-medium text-xs">⚪ Natural River Pebbles</span>
                  <span className="text-[10px] text-muted-foreground">
                    Landscaping Pebbles &amp; Cobbles (EN / HI / GU)
                  </span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onAttachCatalogPdf("stonecrete")}>
                <div className="flex flex-col">
                  <span className="font-medium text-xs">🪨 Stonecrete Architectural Renders</span>
                  <span className="text-[10px] text-muted-foreground">
                    Exposed Aggregate Finishes &amp; Applications (EN / HI / GU)
                  </span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onAttachCatalogPdf("semi_precious_inlay")}>
                <div className="flex flex-col">
                  <span className="font-medium text-xs">💎 Semi-Precious Inlay Work</span>
                  <span className="text-[10px] text-muted-foreground">
                    85 Pietra Dura, Pearl &amp; Gem Designs (EN / HI / GU)
                  </span>
                </div>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="outline" className="h-7 text-[11px] gap-1">
                ⚡ {t("communication.templates", "Templates")}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-64">
              {getWhatsappTemplates(isDemoModeClient()).map((tpl) => (
                <DropdownMenuItem
                  key={tpl.title}
                  onClick={() => setInputText(tpl.text)}
                  className="text-xs cursor-pointer"
                >
                  {tpl.title}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Textarea & Send button */}
        <div className="flex items-end gap-2">
          <Textarea
            placeholder={t(
              "communication.typeWhatsappMessage",
              "Type your WhatsApp message (Enter to send, Shift+Enter for newline)...",
            )}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            className="min-h-[60px] max-h-36 text-xs resize-none"
          />
          <Button
            size="icon"
            onClick={handleSend}
            disabled={!inputText.trim()}
            className="h-9 w-9 shrink-0 bg-[#006788] hover:bg-[#00597b] text-white rounded-xl shadow-xs cursor-pointer"
            title="Send Message"
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
