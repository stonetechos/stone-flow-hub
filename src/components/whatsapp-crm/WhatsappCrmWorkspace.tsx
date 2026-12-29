import { useState, useMemo, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  MessageSquare,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Zap,
  Plus,
  ExternalLink,
  Eye,
  EyeOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { openWhatsappToContact } from "@/lib/whatsapp";
import { DEMO_COMPANY_NAME, isDemoModeClient } from "@/lib/demo/brand";
import { getOfficialWhatsappNumber } from "./device-session";
import { WhatsappConversationList } from "./WhatsappConversationList";
import { WhatsappChatArea } from "./WhatsappChatArea";
import { StosCrmMiniApp } from "./StosCrmMiniApp";
import { StoneCatalogPicker } from "./StoneCatalogPicker";
import { WhatsappDeviceStatusBadge } from "./WhatsappDeviceStatusBadge";
import { WhatsappOneTimeSyncDialog } from "./WhatsappOneTimeSyncDialog";
import { CreateNewWhatsappChatDialog } from "./CreateNewWhatsappChatDialog";
import { useWhatsappCrmContext } from "./useWhatsappCrmContext";
import type { WhatsappConversation, WhatsappMessage } from "./types";

const DEMO_SEED_CONVERSATIONS: WhatsappConversation[] = [
  {
    id: "demo-conv-1",
    phone: "919845012345",
    contactName: "Ar. Siddharth Varma",
    companyName: "AuraStone Architectonics Pvt Ltd",
    lastMessage:
      "Quote QTE-DEMO-701 approved (450 sqft Statuario @ ₹8,500 + 18% GST). NEFT advance ₹25.00L remitted.",
    lastMessageAt: "10:45 AM",
    unreadCount: 1,
    leadStage: "won",
    assignedTo: "Aarav Sharma",
    isGoneQuiet: false,
    tags: ["Architect", "Statuario Atrium"],
  },
  {
    id: "demo-conv-2",
    phone: "919820012345",
    contactName: "Ar. Tanya Singhal",
    companyName: "Zenith Living Spaces LLP",
    lastMessage:
      "INV-DEMO-702 settled in full (₹4,93,594 incl. ₹10,000 lumpsum discount). Site sign-off done.",
    lastMessageAt: "Yesterday",
    unreadCount: 0,
    leadStage: "won",
    assignedTo: "Kavita Singhania",
    isGoneQuiet: false,
    tags: ["Interior Designer", "Paid"],
  },
  {
    id: "demo-conv-3",
    phone: "919811012345",
    contactName: "Meera Kapoor",
    companyName: "Elysian Atelier & Interiors",
    lastMessage:
      "For our 36 sqft accent wall, please confirm why installation labour is ₹4,000 lumpsum.",
    lastMessageAt: "Today",
    unreadCount: 1,
    leadStage: "quoted",
    assignedTo: "Kavita Singhania",
    isGoneQuiet: false,
    tags: ["Small Area Lumpsum", "QTE-DEMO-705"],
  },
];

const DEMO_INITIAL_MESSAGES: Record<string, WhatsappMessage[]> = {
  "demo-conv-1": [
    {
      id: "dm-1",
      conversationId: "demo-conv-1",
      sender: "customer",
      text: "Hello Monolith Stoneworks team! We need 450 sqft Bookmatched Italian Statuario Marble 20mm + high-bond adhesive for our Whitefield atrium.",
      timestamp: "10:20 AM",
      status: "read",
    },
    {
      id: "dm-2",
      conversationId: "demo-conv-1",
      sender: "team",
      text: "Namaste Siddharth ji! Sharing QTE-DEMO-701 calculation:\n• 450 sqft × ₹8,500 = ₹38,25,000\n• 25 bags Adhesive × ₹650 = ₹16,250\n• CNC Dry-Lay Lumpsum = ₹15,000\n• Subtotal: ₹38,56,250 + 18% GST (₹6,94,125) = ₹45,50,375\n• Advance Paid (RCT-DEMO-701 + PAY-DEMO-701): ₹25,00,000 → Balance Due: ₹20,50,375.",
      timestamp: "10:35 AM",
      status: "read",
    },
    {
      id: "dm-3",
      conversationId: "demo-conv-1",
      sender: "customer",
      text: "Quote QTE-DEMO-701 approved (450 sqft Statuario @ ₹8,500 + 18% GST). NEFT advance ₹25.00L remitted.",
      timestamp: "10:45 AM",
      status: "read",
    },
  ],
  "demo-conv-2": [
    {
      id: "dm-20",
      conversationId: "demo-conv-2",
      sender: "team",
      text: "Namaste Tanya ji! Sharing Invoice INV-DEMO-702 for Zenith Seaface Penthouse:\n• Sandstone Relief + Sealer Subtotal: ₹4,28,300\n• Lumpsum Discount: -₹10,000 → Taxable ₹4,18,300\n• 18% GST: ₹75,294 → Net Total: ₹4,93,594.",
      timestamp: "Yesterday, 2:10 PM",
      status: "read",
    },
    {
      id: "dm-21",
      conversationId: "demo-conv-2",
      sender: "customer",
      text: "INV-DEMO-702 settled in full (₹4,93,594 incl. ₹10,000 lumpsum discount). Site sign-off done.",
      timestamp: "Yesterday, 4:05 PM",
      status: "read",
    },
  ],
  "demo-conv-3": [
    {
      id: "dm-30",
      conversationId: "demo-conv-3",
      sender: "customer",
      text: "For our 36 sqft accent wall, please confirm why installation labour is ₹4,000 lumpsum.",
      timestamp: "9:30 AM",
      status: "read",
    },
    {
      id: "dm-31",
      conversationId: "demo-conv-3",
      sender: "team",
      text: "Hi Meera ji! Under Monolith Stoneworks policy in STOS, areas under 50 sqft automatically apply the ₹4,000 minimum lumpsum crew charge instead of 36 × ₹80 (₹2,880). See full breakdown in QTE-DEMO-705!",
      timestamp: "9:42 AM",
      status: "read",
    },
  ],
};

// Seed active conversations representing realistic Stone Tech sales interactions (Live mode only)
const SEED_CONVERSATIONS: WhatsappConversation[] = [
  {
    id: "conv-1",
    phone: "919825091234",
    contactName: "Ar. Mehul Panchal",
    companyName: "Studio Vista Architects",
    lastMessage: "Please share the rate for 30mm Gwalior Mint Sandstone and Agra Red.",
    lastMessageAt: "10:45 AM",
    unreadCount: 2,
    leadStage: "qualified",
    assignedTo: "Rishi",
    isGoneQuiet: false,
    tags: ["Architect", "Elevation Cladding"],
  },
  {
    id: "conv-2",
    phone: "919879567890",
    contactName: "Jigar Patel",
    companyName: "Patel Villas & Developers",
    lastMessage: "Quotation QUO-000025 looks good. Can we dispatch the first 500 sq.ft tomorrow?",
    lastMessageAt: "Yesterday",
    unreadCount: 0,
    leadStage: "quoted",
    assignedTo: "Rishi",
    isGoneQuiet: false,
    tags: ["Builder", "Site Delivery"],
  },
  {
    id: "conv-4",
    phone: "919426011223",
    contactName: "Rakesh Shah",
    companyName: "Shah Stones & Marble",
    lastMessage: "Payment for invoice INV-000104 has been transferred via RTGS.",
    lastMessageAt: "Nov 08",
    unreadCount: 0,
    leadStage: "won",
    assignedTo: "Accounts",
    isGoneQuiet: true,
    tags: ["Dealer", "Ledger"],
  },
];

const INITIAL_MESSAGES: Record<string, WhatsappMessage[]> = {
  "conv-1": [
    {
      id: "m-1",
      conversationId: "conv-1",
      sender: "customer",
      text: "Namaste Stone Tech team! We are designing a 4-storey luxury private residence at Bopal, Ahmedabad.",
      timestamp: "10:30 AM",
      status: "read",
    },
    {
      id: "m-2",
      conversationId: "conv-1",
      sender: "team",
      text: "Namaste Mehulbhai! Thank you for thinking of Stone Tech. Which natural stone texture or finish are you envisioning for the facade?",
      timestamp: "10:35 AM",
      status: "read",
    },
    {
      id: "m-3",
      conversationId: "conv-1",
      sender: "customer",
      text: "Please share the rate for 30mm Gwalior Mint Sandstone and Agra Red.",
      timestamp: "10:45 AM",
      status: "read",
    },
  ],
  "conv-2": [
    {
      id: "m-20",
      conversationId: "conv-2",
      sender: "team",
      text: "Namaste Jigar bhai! Here is your verified quotation QUO-000025 for 1,200 sq.ft Dholpur Beige Sandstone.",
      timestamp: "Yesterday, 3:15 PM",
      status: "read",
      attachment: {
        type: "pdf",
        title: "StoneTech_Quotation_QUO-000025.pdf",
        url: "/catalogues/StoneTech_NaturalStone_WallCl_Options_26-27.pdf",
      },
    },
    {
      id: "m-21",
      conversationId: "conv-2",
      sender: "customer",
      text: "Quotation QUO-000025 looks good. Can we dispatch the first 500 sq.ft tomorrow?",
      timestamp: "Yesterday, 4:20 PM",
      status: "read",
    },
  ],
  "conv-4": [
    {
      id: "m-40",
      conversationId: "conv-4",
      sender: "customer",
      text: "Payment for invoice INV-000104 has been transferred via RTGS.",
      timestamp: "Nov 08, 2:10 PM",
      status: "read",
    },
  ],
};

function formatChatTime(dateStr?: string | null): string {
  if (!dateStr) return "Active";
  try {
    const d = new Date(dateStr);
    const now = new Date();
    const isToday = d.toDateString() === now.toDateString();
    if (isToday) {
      return d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
    }
    const diffDays = Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 7) {
      return d.toLocaleDateString("en-IN", { weekday: "short" });
    }
    return d.toLocaleDateString("en-IN", { month: "short", day: "numeric" });
  } catch {
    return "Recent";
  }
}

function mapEnquiryLeadStage(stage?: string | null): WhatsappConversation["leadStage"] {
  if (!stage) return "new";
  if (stage === "new_lead") return "new";
  if (stage === "customer_quotation_sent" || stage === "quoted") return "quoted";
  if (stage === "customer_approved" || stage === "production" || stage === "dispatch") return "won";
  return "qualified";
}

const CUSTOM_CONVERSATIONS_KEY = "stos_whatsapp_custom_conversations_v2";
const CUSTOM_MESSAGES_KEY = "stos_whatsapp_custom_messages_v2";
const HIDE_DEMO_KEY = "stos_whatsapp_hide_demo_chats_v2";

export function WhatsappCrmWorkspace() {
  const { t } = useTranslation();
  const isDemo = isDemoModeClient();
  const convStorageKey = isDemo
    ? "stos_whatsapp_custom_conversations_demo_v1"
    : CUSTOM_CONVERSATIONS_KEY;
  const msgStorageKey = isDemo ? "stos_whatsapp_custom_messages_demo_v1" : CUSTOM_MESSAGES_KEY;
  const hideStorageKey = isDemo ? "stos_whatsapp_hide_demo_chats_demo_v1" : HIDE_DEMO_KEY;
  const baseInitialMessages = isDemo ? DEMO_INITIAL_MESSAGES : INITIAL_MESSAGES;
  const baseSeedConversations = isDemo ? DEMO_SEED_CONVERSATIONS : SEED_CONVERSATIONS;

  // Load custom/imported conversations from scoped localStorage
  const [customConvs, setCustomConvs] = useState<WhatsappConversation[]>(() => {
    try {
      const raw = localStorage.getItem(convStorageKey);
      if (raw) return JSON.parse(raw) as WhatsappConversation[];
    } catch {
      // ignore
    }
    return [];
  });

  // Load custom/imported messages map from scoped localStorage
  const [messagesMap, setMessagesMap] = useState<Record<string, WhatsappMessage[]>>(() => {
    try {
      const raw = localStorage.getItem(msgStorageKey);
      if (raw) {
        return {
          ...baseInitialMessages,
          ...(JSON.parse(raw) as Record<string, WhatsappMessage[]>),
        };
      }
    } catch {
      // ignore
    }
    return baseInitialMessages;
  });

  // Toggle for hiding demo/sample data
  const [hideDemo, setHideDemo] = useState<boolean>(() => {
    try {
      return localStorage.getItem(hideStorageKey) === "true";
    } catch {
      return false;
    }
  });

  const [activeConvId, setActiveConvId] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(convStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as WhatsappConversation[];
        if (parsed.length > 0) return parsed[0].id;
      }
    } catch {
      // fallback
    }
    return isDemo ? "demo-conv-1" : "conv-1";
  });

  const [crmPanelOpen, setCrmPanelOpen] = useState(true);
  const [stonePickerOpen, setStonePickerOpen] = useState(false);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [newChatModalOpen, setNewChatModalOpen] = useState(false);
  const [stagedText, setStagedText] = useState("");

  // Save custom conversations whenever changed
  useEffect(() => {
    try {
      localStorage.setItem(convStorageKey, JSON.stringify(customConvs));
    } catch {
      // ignore
    }
  }, [convStorageKey, customConvs]);

  // Save custom messages whenever changed
  useEffect(() => {
    try {
      localStorage.setItem(msgStorageKey, JSON.stringify(messagesMap));
    } catch {
      // ignore
    }
  }, [msgStorageKey, messagesMap]);

  // 1. Query all open CRM leads / enquiries from STOS
  const { data: openEnquiries, refetch: refetchEnquiries } = useQuery({
    queryKey: ["enquiries", "whatsapp-command-center"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("enquiries")
        .select(
          `
          id,
          enquiry_no,
          requirement,
          stage,
          budget_inr,
          assigned_to,
          created_at,
          customer_id,
          customer:customers!enquiries_customer_id_fkey(
            id,
            name,
            primary_phone,
            whatsapp,
            customer_code,
            customer_type
          )
        `,
        )
        .not("stage", "in", '("completed","lost","cancelled")')
        .order("created_at", { ascending: false })
        .limit(100);

      if (error) {
        console.warn("Could not fetch open enquiries for WhatsApp command center:", error.message);
        return [];
      }
      return data ?? [];
    },
  });

  // 2. Query all active CRM customers from STOS with contact numbers
  const { data: realCustomers, refetch: refetchCustomers } = useQuery({
    queryKey: ["customers", "whatsapp-command-center"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("customers")
        .select("id, name, primary_phone, whatsapp, customer_type, customer_code, updated_at")
        .or("primary_phone.not.is.null,whatsapp.not.is.null")
        .order("updated_at", { ascending: false })
        .limit(100);

      if (error) {
        console.warn("Could not fetch customers for WhatsApp command center:", error.message);
        return [];
      }
      return data ?? [];
    },
  });

  // Merge custom imported chats, live open CRM leads, active customers, and seed chats
  const mergedConversations = useMemo(() => {
    const list: WhatsappConversation[] = [];
    const seenPhones = new Set<string>();

    // Priority 1: User-imported or dynamically created conversations
    for (const custom of customConvs) {
      const key10 = custom.phone.replace(/\D/g, "").slice(-10);
      if (!seenPhones.has(key10)) {
        seenPhones.add(key10);
        list.push(custom);
      }
    }

    // Priority 2: Add all open leads from CRM enquiries
    if (openEnquiries && openEnquiries.length > 0) {
      for (const enq of openEnquiries) {
        const cust = enq.customer as {
          id: string;
          name: string;
          primary_phone?: string | null;
          whatsapp?: string | null;
          customer_code?: string | null;
          customer_type?: string | null;
        } | null;

        const rawPhone = cust?.whatsapp || cust?.primary_phone || "";
        const digits = rawPhone.replace(/\D/g, "");
        if (digits.length >= 10) {
          const key10 = digits.slice(-10);
          if (!seenPhones.has(key10)) {
            seenPhones.add(key10);
            const stageLabel = (enq.stage || "new_lead").replace(/_/g, " ");
            const isStale =
              Date.now() - new Date(enq.created_at).getTime() > 3 * 24 * 60 * 60 * 1000;
            list.push({
              id: `enq-${enq.id}`,
              phone: digits.length === 10 ? `91${digits}` : digits,
              contactName: cust?.name || "Prospective Lead",
              companyName: cust?.customer_type
                ? cust.customer_type.replace(/_/g, " ")
                : cust?.customer_code || undefined,
              lastMessage: enq.requirement ? enq.requirement : `Open Lead (${enq.enquiry_no})`,
              lastMessageAt: formatChatTime(enq.created_at),
              unreadCount: enq.stage === "new_lead" ? 1 : 0,
              leadStage: mapEnquiryLeadStage(enq.stage),
              assignedTo: enq.assigned_to ? String(enq.assigned_to) : "Sales",
              isGoneQuiet: isStale,
              tags: [enq.enquiry_no, stageLabel],
            });
          }
        }
      }
    }

    // Priority 3: Add remaining active CRM customers who have phone numbers
    if (realCustomers && realCustomers.length > 0) {
      for (const cust of realCustomers) {
        const rawPhone = cust.whatsapp || cust.primary_phone || "";
        const digits = rawPhone.replace(/\D/g, "");
        if (digits.length >= 10) {
          const key10 = digits.slice(-10);
          if (!seenPhones.has(key10)) {
            seenPhones.add(key10);
            list.push({
              id: `cust-${cust.id}`,
              phone: digits.length === 10 ? `91${digits}` : digits,
              contactName: cust.name,
              companyName: cust.customer_type
                ? cust.customer_type.replace(/_/g, " ")
                : cust.customer_code || undefined,
              lastMessage: "Customer record synced from STOS CRM",
              lastMessageAt: formatChatTime(cust.updated_at),
              unreadCount: 0,
              leadStage: "qualified",
              assignedTo: "Sales",
              isGoneQuiet: false,
              tags: [cust.customer_type ? cust.customer_type.replace(/_/g, " ") : "Client"],
            });
          }
        }
      }
    }

    // Priority 4: Include seed demo conversations only if not hidden and no custom chats
    if (!hideDemo) {
      for (const seed of baseSeedConversations) {
        const key10 = seed.phone.replace(/\D/g, "").slice(-10);
        if (!seenPhones.has(key10)) {
          seenPhones.add(key10);
          list.push(seed);
        }
      }
    }

    return list;
  }, [customConvs, openEnquiries, realCustomers, hideDemo, baseSeedConversations]);

  const activeConv = useMemo(() => {
    const officialPhoneDigits = getOfficialWhatsappNumber().replace(/\D/g, "");
    return (
      mergedConversations.find((c) => c.id === activeConvId) ??
      mergedConversations[0] ?? {
        id: "conv-empty-terminal",
        phone: officialPhoneDigits,
        contactName: isDemo ? `${DEMO_COMPANY_NAME} Atelier` : "Stone Tech Architectural Atelier",
        companyName: getOfficialWhatsappNumber(),
        lastMessage: "Click '+ New' or 'One-Time Sync' to connect client chats.",
        lastMessageAt: "Just now",
        unreadCount: 0,
        leadStage: "qualified" as const,
        assignedTo: isDemo ? "Aarav Sharma" : "Rishi",
        isGoneQuiet: false,
        tags: ["Official Terminal"],
      }
    );
  }, [mergedConversations, activeConvId, isDemo]);

  const activeMessages = useMemo(() => {
    if (messagesMap[activeConv.id]) {
      return messagesMap[activeConv.id];
    }
    const snippet = activeConv.lastMessage || "Natural stone architectural requirement";
    return [
      {
        id: `init-${activeConv.id}`,
        conversationId: activeConv.id,
        sender: "customer" as const,
        text:
          snippet.startsWith("Namaste") || snippet.startsWith("Hi")
            ? snippet
            : `Namaste ${isDemo ? DEMO_COMPANY_NAME : "Stone Tech"}! Inquiring regarding: ${snippet}`,
        timestamp: activeConv.lastMessageAt || "Recent",
        status: "read" as const,
      },
    ];
  }, [messagesMap, activeConv, isDemo]);

  // STOS Customer context hook: automatically matches customer by phone number
  const crmContext = useWhatsappCrmContext(activeConv?.phone);

  const handleSendMessage = (text: string) => {
    if (!activeConv) return;
    const newMsg: WhatsappMessage = {
      id: `m-${Date.now()}`,
      conversationId: activeConv.id,
      sender: "team",
      text,
      timestamp: "Just now",
      status: "sent",
    };

    setMessagesMap((prev) => ({
      ...prev,
      [activeConv.id]: [...(prev[activeConv.id] ?? []), newMsg],
    }));

    // Trigger WhatsApp Web dispatch directly
    openWhatsappToContact(activeConv.phone, text, null, { mode: "web" });
    toast.success(`Opening WhatsApp Web for ${activeConv.contactName}...`);

    // Update last message in custom conversations if it exists there, or add it
    setCustomConvs((prev) => {
      const exists = prev.some((c) => c.id === activeConv.id);
      if (exists) {
        return prev.map((c) =>
          c.id === activeConv.id
            ? { ...c, lastMessage: text, lastMessageAt: "Just now", unreadCount: 0 }
            : c,
        );
      }
      return [
        {
          ...activeConv,
          lastMessage: text,
          lastMessageAt: "Just now",
          unreadCount: 0,
        },
        ...prev,
      ];
    });
  };

  const handleSyncCrmDirectory = async () => {
    setHideDemo(true);
    try {
      localStorage.setItem(hideStorageKey, "true");
    } catch {
      // ignore
    }
    const [enqRes, custRes] = await Promise.all([refetchEnquiries(), refetchCustomers()]);
    const enqCount = enqRes.data?.length ?? 0;
    const custCount = custRes.data?.length ?? 0;
    toast.success(
      `Synchronized ${custCount} CRM customer(s) & ${enqCount} lead(s) into WhatsApp Workspace!`,
    );
  };

  const handleImportConversation = (conv: WhatsappConversation, msgs: WhatsappMessage[]) => {
    setCustomConvs((prev) => [conv, ...prev.filter((c) => c.id !== conv.id)]);
    setMessagesMap((prev) => ({
      ...prev,
      [conv.id]: msgs,
    }));
    setActiveConvId(conv.id);
  };

  const handleClearDemoData = () => {
    setHideDemo(true);
    try {
      localStorage.setItem(hideStorageKey, "true");
    } catch {
      // ignore
    }
    if (customConvs.length > 0) {
      setActiveConvId(customConvs[0].id);
    }
  };

  const handleCreateChat = (conv: WhatsappConversation, initialMsg?: WhatsappMessage) => {
    setCustomConvs((prev) => [conv, ...prev.filter((c) => c.id !== conv.id)]);
    if (initialMsg) {
      setMessagesMap((prev) => ({
        ...prev,
        [conv.id]: [initialMsg],
      }));
    }
    setActiveConvId(conv.id);
  };

  const handleAttachCatalogPdf = (
    type:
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
      | "semi_precious_inlay" = "stone",
  ) => {
    const brandName = isDemo ? DEMO_COMPANY_NAME : "Stone Tech";
    if (type === "glass_bricks") {
      const text = `Namaste! Here is our verified *${brandName} 2026 Solid Glass Bricks Architectural Catalog* (PDF, 34 Pages):\nhttps://stonetech.in/catalogues/StoneTech_Solid_Glass_Bricks_Catalogue_2026.pdf\n\nIt features our complete luxury collection of Super Clear, Bubble, Wave, Rock finish, and colored crystal solid glass bricks for luminous architectural partitions and facade installations.`;
      handleInsertToChat(text);
    } else if (type === "hollow_glass_bricks") {
      const text = `Namaste! Here is our verified *${brandName} 2026 Hollow & Architectural Glass Bricks Catalog* (PDF, 49 Pages):\nhttps://stonetech.in/catalogues/StoneTech_Glass_Bricks_Catalogue_2026.pdf\n\nIt features our full collection of Clear (Seaview, Sahara, New Wavy, Bubbles, Clarity, Ice) and In-Color / Colored glass blocks engineered with dual-cavity thermal insulation and the VetroKwik™ dry-interlocking system.`;
      handleInsertToChat(text);
    } else if (type === "stone_veneer") {
      const text = `Namaste! Here is our verified *${brandName} 2026 Ultra-Thin Flexible Stone Veneer Architectural Catalog* (106 Pages, 98 Master Patterns) across Slate, Sandstone, Marble, and Limestone (~1.5 kg/m²):\n\n📄 *English Edition:* https://stonetech.in/catalogues/StoneTech_Stone_Veneer_Catalogue_English.pdf\n📄 *हिंदी संस्करण:* https://stonetech.in/catalogues/StoneTech_Stone_Veneer_Catalogue_Hindi.pdf\n📄 *ગુજરાતી આવૃત્તિ:* https://stonetech.in/catalogues/StoneTech_Stone_Veneer_Catalogue_Gujarati.pdf\n\nWould you like project pricing or material swatches for your curved walls, facades, or furniture?`;
      handleInsertToChat(text);
    } else if (type === "clay_veneers") {
      const text = `Namaste! Here is our verified *${brandName} 2026 Flexible Clay Veneers Architectural Catalog*:\n\n📄 *English Edition:* https://stonetech.in/catalogues/StoneTech_Flexible_Clay_Veneers_Catalogue_English.pdf\n📄 *हिंदी संस्करण:* https://stonetech.in/catalogues/StoneTech_Flexible_Clay_Veneers_Catalogue_Hindi.pdf\n📄 *ગુજરાતી આવૃત્તિ:* https://stonetech.in/catalogues/StoneTech_Flexible_Clay_Veneers_Catalogue_Gujarati.pdf\n\nLightweight, flexible, and weather-resistant architectural clay veneers for facades and interiors.`;
      handleInsertToChat(text);
    } else if (type === "stone_murals") {
      const text = `Namaste! Here is our verified *${brandName} 2026 Hand-Carved 3D Stone Murals Catalog* (115 Designs):\n\n📄 *English Edition:* https://stonetech.in/catalogues/StoneTech_Stone_Murals_Catalogue_English.pdf\n📄 *हिंदी संस्करण:* https://stonetech.in/catalogues/StoneTech_Stone_Murals_Catalogue_Hindi.pdf\n📄 *ગુજરાતી આવૃત્તિ:* https://stonetech.in/catalogues/StoneTech_Stone_Murals_Catalogue_Gujarati.pdf\n\nSpiritual, botanical, wildlife, and architectural 3D relief murals for feature walls and sanctuaries.`;
      handleInsertToChat(text);
    } else if (type === "stone_sculptures") {
      const text = `Namaste! Here is our verified *${brandName} 2026 Stone Sculptures & Decorative Articles Catalog*:\n\n📄 *English Edition:* https://stonetech.in/catalogues/StoneTech_Stone_Sculptures_Catalogue_English.pdf\n📄 *हिंदी संस्करण:* https://stonetech.in/catalogues/StoneTech_Stone_Sculptures_Catalogue_Hindi.pdf\n📄 *ગુજરાતી આવૃત્તિ:* https://stonetech.in/catalogues/StoneTech_Stone_Sculptures_Catalogue_Gujarati.pdf`;
      handleInsertToChat(text);
    } else if (type === "stone_basins") {
      const text = `Namaste! Here is our verified *${brandName} 2026 Natural Stone Basins & Sinks Catalog*:\n\n📄 *English Edition:* https://stonetech.in/catalogues/StoneTech_Stone_Basins_Catalogue_English.pdf\n📄 *हिंदी संस्करण:* https://stonetech.in/catalogues/StoneTech_Stone_Basins_Catalogue_Hindi.pdf\n📄 *ગુજરાતી આવૃત્તિ:* https://stonetech.in/catalogues/StoneTech_Stone_Basins_Catalogue_Gujarati.pdf`;
      handleInsertToChat(text);
    } else if (type === "pebbles") {
      const text = `Namaste! Here is our verified *${brandName} 2026 Natural River Pebbles & Cobbles Catalog*:\n\n📄 *English Edition:* https://stonetech.in/catalogues/StoneTech_Stone_Pebbles_Catalogue_English.pdf\n📄 *हिंदी संस्करण:* https://stonetech.in/catalogues/StoneTech_Stone_Pebbles_Catalogue_Hindi.pdf\n📄 *ગુજરાતી આવૃત્તિ:* https://stonetech.in/catalogues/StoneTech_Stone_Pebbles_Catalogue_Gujarati.pdf`;
      handleInsertToChat(text);
    } else if (type === "stonecrete") {
      const text = `Namaste! Here is our verified *${brandName} 2026 Stonecrete Exposed Aggregate Renders Catalog* (32 Finishes & Live Installations):\n\n📄 *English Edition:* https://stonetech.in/catalogues/StoneTech_Stonecrete_Catalogue_English.pdf\n📄 *हिंदी संस्करण:* https://stonetech.in/catalogues/StoneTech_Stonecrete_Catalogue_Hindi.pdf\n📄 *ગુજરાતી આવૃત્તિ:* https://stonetech.in/catalogues/StoneTech_Stonecrete_Catalogue_Gujarati.pdf\n\nWashed natural stone aggregate render for facades, pathways, boundary walls, and plazas.`;
      handleInsertToChat(text);
    } else if (type === "semi_precious_inlay") {
      const text = `Namaste! Here is our verified *${brandName} 2026 Semi-Precious Inlay & Pietra Dura Catalog* (85 Master Creations):\n\n📄 *English Edition:* https://stonetech.in/catalogues/StoneTech_Semi_Precious_Inlay_Catalogue_English.pdf\n📄 *हिंदी संस्करण:* https://stonetech.in/catalogues/StoneTech_Semi_Precious_Inlay_Catalogue_Hindi.pdf\n📄 *ગુજરાતી આવૃત્તિ:* https://stonetech.in/catalogues/StoneTech_Semi_Precious_Inlay_Catalogue_Gujarati.pdf\n\nBespoke hand-inlaid Mother-of-Pearl, Lapis Lazuli, Malachite, Carnelian & Abalone artistry for mandirs, floors, walls, and furniture.`;
      handleInsertToChat(text);
    } else {
      const text = `Namaste! Here is our verified *${brandName} 2026 Architectural Wall Cladding & Natural Stone Catalog* (71 Pages, 275 Patterns):\n\n📄 *English Edition:* https://stonetech.in/catalogues/StoneTech_NaturalStone_WallCl_Options_English.pdf\n📄 *हिंदी संस्करण:* https://stonetech.in/catalogues/StoneTech_NaturalStone_WallCl_Options_Hindi.pdf\n📄 *ગુજરાતી આવૃત્તિ:* https://stonetech.in/catalogues/StoneTech_NaturalStone_WallCl_Options_Gujarati.pdf\n\nIt features our complete range of Agra Red, Gwalior Mint, Dholpur Sandstone, Travertine, and bespoke CNC reliefs.`;
      handleInsertToChat(text);
    }
  };

  const handleInsertToChat = (text: string) => {
    setStagedText(text);
    // Reset after triggering so future insertions can occur
    setTimeout(() => setStagedText(""), 200);
  };

  return (
    <div className="flex flex-col h-[calc(100vh-140px)] min-h-[580px] bg-background border rounded-xl overflow-hidden shadow-xs">
      {/* Subheader / Status Bar */}
      <div className="px-4 py-2 bg-muted/40 border-b flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <div className="h-2 w-2 rounded-full bg-[#006788] animate-pulse" />
          <span className="font-semibold text-foreground flex items-center gap-1.5">
            <MessageSquare className="h-3.5 w-3.5 text-[#006788] dark:text-[#38bdf8]" />
            {t("communication.workspaceTitle", "STOS WhatsApp CRM Workspace")}
          </span>
          <WhatsappDeviceStatusBadge onOpenSync={() => setSyncModalOpen(true)} />

          <Button
            size="sm"
            onClick={() => setSyncModalOpen(true)}
            className="h-7 px-2.5 text-xs font-bold gap-1.5 bg-[#006788] hover:bg-[#00597b] text-white shadow-2xs cursor-pointer"
            title="Open WhatsApp Business - STOS"
          >
            <Zap className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">WhatsApp Sync</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              window.open("https://web.whatsapp.com", "_blank", "noopener,noreferrer");
              toast.success(`Launching Official WhatsApp Web (${getOfficialWhatsappNumber()})...`);
            }}
            className="h-7 px-2.5 text-xs font-semibold gap-1.5 border-[#c9d1d4] dark:border-[#00597b] text-[#015474] hover:bg-[#e0f1f5] dark:text-[#67e8f9] dark:hover:bg-[#015474]/40 cursor-pointer shadow-2xs"
            title={`Open Official WhatsApp Web in browser (${getOfficialWhatsappNumber()})`}
          >
            <ExternalLink className="h-3.5 w-3.5 text-[#006788] dark:text-[#38bdf8]" />
            <span className="hidden sm:inline">WhatsApp Web</span>
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs gap-1 text-muted-foreground hover:text-foreground"
            onClick={() => {
              const next = !hideDemo;
              setHideDemo(next);
              try {
                localStorage.setItem(hideStorageKey, String(next));
              } catch {
                // ignore
              }
              toast.info(next ? "Sample demo chats hidden." : "Sample demo chats visible.");
            }}
            title={hideDemo ? "Show sample/demo chats" : "Hide sample/demo chats"}
          >
            {hideDemo ? (
              <>
                <Eye className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Show Samples</span>
              </>
            ) : (
              <>
                <EyeOff className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Hide Samples</span>
              </>
            )}
          </Button>

          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs gap-1"
            onClick={() => setStonePickerOpen(true)}
          >
            <span className="hidden sm:inline">
              {t("communication.stoneCatalog", "Stone Catalog")}
            </span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs gap-1"
            onClick={() => setCrmPanelOpen(!crmPanelOpen)}
            title={
              crmPanelOpen
                ? t("communication.collapseCrm", "Collapse CRM Panel")
                : t("communication.expandCrm", "Expand CRM Panel")
            }
          >
            {crmPanelOpen ? (
              <>
                <PanelRightClose className="h-3.5 w-3.5" />
                <span className="hidden md:inline">{t("communication.hideCrm", "Hide CRM")}</span>
              </>
            ) : (
              <>
                <PanelRightOpen className="h-3.5 w-3.5" />
                <span className="hidden md:inline">{t("communication.showCrm", "Show CRM")}</span>
              </>
            )}
          </Button>
        </div>
      </div>

      {/* 3-Column Main Area */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Column: Conversations List (280px - 320px) */}
        <div className="w-72 sm:w-80 shrink-0 h-full">
          <WhatsappConversationList
            conversations={mergedConversations}
            activeId={activeConv.id}
            onSelectConversation={(c) => setActiveConvId(c.id)}
            onOpenNewChat={() => setNewChatModalOpen(true)}
            onOpenSync={() => setSyncModalOpen(true)}
          />
        </div>

        {/* Center Column: Live Chat Area (flex-1) */}
        <div className="flex-1 h-full min-w-0 border-r">
          <WhatsappChatArea
            conversation={activeConv}
            messages={activeMessages}
            onSendMessage={handleSendMessage}
            onOpenStonePicker={() => setStonePickerOpen(true)}
            onAttachCatalogPdf={handleAttachCatalogPdf}
            insertedText={stagedText}
          />
        </div>

        {/* Right Column: STOS CRM Mini App (340px - 400px) */}
        {crmPanelOpen && (
          <div className="w-80 lg:w-96 shrink-0 h-full bg-background transition-all">
            <StosCrmMiniApp
              phone={activeConv.phone}
              contactName={activeConv.contactName}
              crmContext={crmContext}
              onInsertToChat={handleInsertToChat}
              onAttachCatalogPdf={handleAttachCatalogPdf}
            />
          </div>
        )}
      </div>

      {/* Standalone Stone Catalog Dialog */}
      <Dialog open={stonePickerOpen} onOpenChange={setStonePickerOpen}>
        <DialogContent className="max-w-xl p-4">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold flex items-center gap-2">
              {t("communication.stoneCatalogModal", "Natural Stone Product Catalog")}
            </DialogTitle>
          </DialogHeader>
          <StoneCatalogPicker
            onInsertText={(text) => {
              handleInsertToChat(text);
              setStonePickerOpen(false);
            }}
            onAttachCatalogPdf={(type) => {
              handleAttachCatalogPdf(type);
              setStonePickerOpen(false);
            }}
          />
        </DialogContent>
      </Dialog>

      {/* WhatsApp One-Time Synchronisation Center */}
      <WhatsappOneTimeSyncDialog
        open={syncModalOpen}
        onOpenChange={setSyncModalOpen}
        onImportConversation={handleImportConversation}
        onClearDemoData={handleClearDemoData}
        onSyncCrmContacts={handleSyncCrmDirectory}
      />

      {/* New WhatsApp Chat Dialog */}
      <CreateNewWhatsappChatDialog
        open={newChatModalOpen}
        onOpenChange={setNewChatModalOpen}
        onCreateChat={handleCreateChat}
      />
    </div>
  );
}
