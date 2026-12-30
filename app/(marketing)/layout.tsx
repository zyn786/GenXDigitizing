import { Nav } from "@/components/marketing/Nav";
import { Footer } from "@/components/marketing/Footer";
import { TopBar } from "@/components/marketing/TopBar";
import { BackToTop } from "@/components/shared/BackToTop";
import { ExitIntent } from "@/components/shared/ExitIntent";
import { OfferBanner } from "@/components/marketing/OfferBanner";
import { WhatsAppWidget } from "@/components/marketing/WhatsAppWidget";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <OfferBanner />
      <TopBar />
      <Nav topOffset="36px" />
      <ExitIntent />
      {/* LiveOrderGate is mounted once in app/layout.tsx. It was mounted
          here too, so both instances polled independently and every order
          produced two identical toasts. */}
      <div className="pt-[100px]">{children}</div>
      <Footer />
      <BackToTop />
      <WhatsAppWidget />
    </>
  );
}
