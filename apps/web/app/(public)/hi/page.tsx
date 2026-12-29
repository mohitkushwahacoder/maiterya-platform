import { HiHomePage } from "@ui/hi-home";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "MAITERYA — जलवायु कार्य और बाल अधिकार",
  description: "भारत में जलवायु कार्य और बाल अधिकार के लिए मैत्रेय का डिजिटल घर।",
};

export const dynamic = "force-dynamic";

export default async function HiRootPage() {
  return <HiHomePage />;
}
