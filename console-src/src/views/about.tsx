import { useAnimationControls } from "motion/react"
import * as m from "motion/react-m"
import { Star } from "lucide-react"
import { CopyButton } from "@/components/fx"
import { Button } from "@/components/ui/button"
import { REPO_URL } from "@/lib/api"

/* Pixel sparkles around the avatar, one per wire colour. */
const SPARKS = [
  ["6%", "20%", "#5eead4", "0s"],
  ["88%", "12%", "#a78bfa", "0.7s"],
  ["92%", "64%", "#fbbf24", "1.4s"],
  ["2%", "70%", "#a78bfa", "2.1s"],
]

export function About() {
  const avatar = useAnimationControls()
  const hop = () => avatar.start({ y: [0, -22, 0, -8, 0], transition: { duration: 0.55 } })

  return (
    <div>
      <h1 className="title">Built by Amanuel</h1>
      <div className="mt-10 flex flex-col items-center gap-8 md:flex-row md:items-end md:gap-12">
        <div className="relative w-56 shrink-0 max-md:order-2 sm:w-72">
          {SPARKS.map(([left, top, color, delay]) => (
            <span key={left} aria-hidden="true" className="absolute size-2" style={{ left, top, color, background: "currentColor", boxShadow: "0 -8px currentColor, 0 8px currentColor, -8px 0 currentColor, 8px 0 currentColor", animation: `twinkle 2.8s steps(2) ${delay} infinite` }} />
          ))}
          <m.button type="button" aria-label="Make Amanuel hop" onClick={hop} onHoverStart={hop} animate={avatar} className="block w-full rounded-lg px-6">
            <img src="/assets/avatar.svg" width={320} height={340} alt="Amanuel as a blocky pixel character, smiling" className="h-auto w-full [image-rendering:pixelated]" />
          </m.button>
          <div aria-hidden="true" className="h-2 bg-[repeating-linear-gradient(90deg,#5eead4_0_16px,#a78bfa_16px_32px,#fbbf24_32px_48px)]" />
        </div>

        <div className="min-w-0 max-md:contents md:pb-16">
          <p className="pixel-bubble mx-1.5 max-w-sm px-5 py-4 font-pixel text-xl leading-8 max-md:order-1 sm:text-2xl sm:leading-9">
            Star this repo and share it with friends if you ship something cool.
          </p>
          <div className="max-md:order-3 max-md:text-center md:mt-10">
            <div className="flex flex-wrap justify-center gap-3 md:justify-start">
              <Button asChild size="lg" onPointerEnter={hop} onFocus={hop}>
                <a href={REPO_URL} target="_blank" rel="noopener noreferrer">
                  <Star />
                  Star on GitHub
                </a>
              </Button>
              <CopyButton text={REPO_URL} label="Copy share link" size="lg" />
            </div>
            <p className="mt-4 text-sm text-muted-foreground">MIT licensed.</p>
          </div>
        </div>
      </div>
    </div>
  )
}
