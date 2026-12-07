import { useState, useEffect } from "react";
import { Download, Laptop, PlusSquare, Share, Smartphone, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  STOS_ANDROID_APK_URL,
  STOS_ANDROID_APK_VERSION,
  getBrowserDownloadCapabilities,
  usePwaInstallPrompt,
  type BrowserDownloadCapabilities,
} from "@/lib/app/download";
import { cn } from "@/lib/utils";

function triggerApkDownload() {
  toast.success(`Downloading STOS Android App (${STOS_ANDROID_APK_VERSION})…`, {
    description: "Once downloaded, open stonetechos.apk on your Android device to install.",
  });
  const a = document.createElement("a");
  a.href = STOS_ANDROID_APK_URL;
  a.download = "stonetechos.apk";
  a.rel = "noopener noreferrer";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function StosInstallGuideDialog({
  open,
  onOpenChange,
  caps,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  caps: BrowserDownloadCapabilities;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md p-5 rounded-3xl">
        <DialogHeader>
          <DialogTitle className="text-base font-bold flex items-center gap-2 text-foreground">
            {caps.isIOS ? (
              <Share className="h-4 w-4 text-teal-600" />
            ) : (
              <Laptop className="h-4 w-4 text-teal-600" />
            )}
            <span>
              {caps.isIOS
                ? "Install STOS on iPhone / iPad"
                : caps.isMacSafari
                  ? "Install STOS on Mac Safari"
                  : "Install STOS Web App"}
            </span>
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Launch STOS directly from your Home Screen or Dock without opening the website first:
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2 text-xs">
          {caps.isIOS ? (
            <>
              <div className="flex items-start gap-3 p-3 rounded-2xl bg-muted/40 border border-border/60">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-600 text-white font-bold text-xs">
                  1
                </div>
                <div className="space-y-0.5">
                  <div className="font-semibold text-foreground flex items-center gap-1.5">
                    <span>Tap the Share button</span>
                    <Share className="h-3.5 w-3.5 text-blue-500 inline" />
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    In Safari&apos;s toolbar, tap the square Share icon with an upward arrow.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-3 rounded-2xl bg-muted/40 border border-border/60">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-600 text-white font-bold text-xs">
                  2
                </div>
                <div className="space-y-0.5">
                  <div className="font-semibold text-foreground flex items-center gap-1.5">
                    <span>Tap &quot;Add to Home Screen&quot;</span>
                    <PlusSquare className="h-3.5 w-3.5 text-emerald-500 inline" />
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Select <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
                  </p>
                </div>
              </div>
            </>
          ) : caps.isMacSafari ? (
            <div className="flex items-start gap-3 p-3 rounded-2xl bg-muted/40 border border-border/60">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-600 text-white font-bold text-xs">
                1
              </div>
              <div className="space-y-0.5">
                <div className="font-semibold text-foreground">
                  Safari Menu &rarr; File &rarr; Add to Dock
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Click <strong>File &rarr; Add to Dock…</strong> (or Share &rarr; Add to Dock) to
                  install STOS as a standalone Mac app.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-3 p-3 rounded-2xl bg-muted/40 border border-border/60">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-600 text-white font-bold text-xs">
                1
              </div>
              <div className="space-y-0.5">
                <div className="font-semibold text-foreground">
                  Install STOS from Browser Address Bar
                </div>
                <p className="text-[11px] text-muted-foreground">
                  In Chrome or Edge, click the <strong>Install STOS</strong> icon in the address bar
                  (or open browser menu &rarr; <strong>Install Stone Tech OS</strong>).
                </p>
              </div>
            </div>
          )}

          <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span className="text-[11px] font-medium leading-tight">
              Installed STOS opens straight into your ERP workspace every time.
            </span>
          </div>

          <div className="pt-1 border-t border-border/60 flex items-center justify-between gap-2">
            <span className="text-[11px] text-muted-foreground">
              Need the Android installer file?
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={triggerApkDownload}
              className="h-7 text-xs gap-1.5"
            >
              <Download className="h-3.5 w-3.5" />
              Download APK ({STOS_ANDROID_APK_VERSION})
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Compact browser download card for /auth (Login) and /demo so visitors on any
 * phone or desktop browser can download the Android APK or install the Web App.
 */
export function AppDownloadCard({ className }: { className?: string }) {
  const [caps, setCaps] = useState<BrowserDownloadCapabilities | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const { canPromptInstall, promptInstall } = usePwaInstallPrompt();

  useEffect(() => {
    setCaps(getBrowserDownloadCapabilities());
  }, []);

  if (!caps || caps.isNative) return null;

  const handleInstallWebApp = async () => {
    if (canPromptInstall) {
      const outcome = await promptInstall();
      if (outcome === "accepted") {
        toast.success("STOS Web App installed! Launch it directly from your home screen or dock.");
        return;
      }
    }
    setGuideOpen(true);
  };

  return (
    <>
      <div
        className={cn(
          "rounded-xl border border-border/80 bg-muted/30 p-3.5 space-y-2.5 text-left",
          className,
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-teal-600 text-white">
              <Smartphone className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground leading-tight">
                Download STOS App
              </p>
              <p className="text-[11px] text-muted-foreground leading-tight">
                Opens STOS directly without visiting the website first
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={triggerApkDownload}
            className="h-8 text-xs font-semibold border-emerald-600/40 bg-emerald-600/10 text-emerald-800 hover:bg-emerald-600 hover:text-white dark:text-emerald-300 dark:hover:text-white gap-1.5"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            <span>Android APK ({STOS_ANDROID_APK_VERSION})</span>
          </Button>
          {!caps.isStandalone && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleInstallWebApp()}
              className="h-8 text-xs font-semibold gap-1.5"
            >
              <Laptop className="h-3.5 w-3.5 shrink-0" />
              <span>{caps.isIOS ? "Install on iPhone" : "Install Browser App"}</span>
            </Button>
          )}
        </div>
      </div>

      <StosInstallGuideDialog open={guideOpen} onOpenChange={setGuideOpen} caps={caps} />
    </>
  );
}

/**
 * Inline pill button for the Demo Mode banner and /demo screen so anyone
 * exploring the demo in a browser can download the APK or install STOS in 1 click.
 */
export function DemoDownloadButton({ className }: { className?: string }) {
  const [caps, setCaps] = useState<BrowserDownloadCapabilities | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const { canPromptInstall, promptInstall } = usePwaInstallPrompt();

  useEffect(() => {
    setCaps(getBrowserDownloadCapabilities());
  }, []);

  if (!caps || caps.isNative) return null;

  const handleClick = async () => {
    if (caps.isAndroid) {
      triggerApkDownload();
      return;
    }
    if (canPromptInstall) {
      const outcome = await promptInstall();
      if (outcome === "accepted") {
        toast.success("STOS App installed!");
        return;
      }
    }
    setGuideOpen(true);
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => void handleClick()}
        className={cn(
          "h-6 px-2.5 text-[11px] font-semibold gap-1.5 border-current/30 bg-background/70 hover:bg-background",
          className,
        )}
      >
        <Download className="h-3 w-3 shrink-0" />
        <span>Download STOS App</span>
      </Button>

      <StosInstallGuideDialog open={guideOpen} onOpenChange={setGuideOpen} caps={caps} />
    </>
  );
}
