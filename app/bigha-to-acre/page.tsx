import type { Metadata } from "next"
import BighaAcreConverter from "@/components/tools/bigha-acre-converter"

export const metadata: Metadata = {
  title: "Bigha to Acre Converter | Land2Land",
  description: "Convert bigha to acres using regional land-measurement references for Haryana, Punjab, Rajasthan, Uttar Pradesh, and more. Includes a custom local conversion option.",
  alternates: { canonical: "https://land2land.com/bigha-to-acre" },
}

export default function BighaToAcrePage() {
  return <main className="min-h-[60vh] bg-background"><BighaAcreConverter /></main>
}
