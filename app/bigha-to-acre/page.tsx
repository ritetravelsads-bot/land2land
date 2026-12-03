import type { Metadata } from "next"
import BighaAcreConverter from "@/components/tools/bigha-acre-converter"

export const metadata: Metadata = {
  title: "Bigha to Acre Converter | Land2Land",
  description: "Convert Bigha to acres with Land2Land’s quick area calculator. Includes a clear note on regional Bigha measurement differences across India.",
  alternates: { canonical: "https://land2land.com/bigha-to-acre" },
}

export default function BighaToAcrePage() {
  return <main className="min-h-[60vh] bg-background"><BighaAcreConverter /></main>
}
