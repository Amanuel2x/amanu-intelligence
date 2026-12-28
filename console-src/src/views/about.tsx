import { useAnimationControls } from "motion/react"
import * as m from "motion/react-m"
import { useState } from "react"
import { Star } from "lucide-react"
import { pixelButton } from "@/components/8bitcn/pixel-button"
import { copyText, REPO_URL } from "@/lib/api"
import { cn } from "@/lib/utils"

export function About() {
  const avatar = useAnimationControls()
  const hop = () => avatar.start({ y: [0, -22, 0, -8, 0], transition: { duration: 0.55 } })
  const [copied, setCopied] = useState<string>()
  const share = async () => {
    setCopied((await copyText(REPO_URL)) ? "Copied" : "Copy failed")
    setTimeout(() => setCopied(undefined), 1400)
  }

  return (
    <div>
      <h1 className="title">Built by Amanuel</h1>
      {/* The title screen: a character, a line of dialogue, two choices. */}
      <div className="relative mt-6 overflow-hidden border border-line bg-surface">
        <div className="relative flex flex-col items-center gap-8 px-5 py-10 md:flex-row md:items-end md:gap-12 md:px-10">
          <div className="relative w-52 shrink-0 max-md:order-2 sm:w-64">
            <m.button type="button" aria-label="Make Amanuel hop" onClick={hop} onHoverStart={hop} animate={avatar} className="block w-full px-4">
              <img src="/assets/avatar.svg" width={320} height={320} alt="Amanuel in pixel art, in a dark puffer jacket holding up a peace sign" className="h-auto w-full [image-rendering:pixelated]" />
            </m.button>
            <div aria-hidden="true" className="h-px bg-line-strong" />
          </div>

          <div className="min-w-0 max-md:contents md:pb-4">
            <p className="pixel-bubble mx-1.5 max-w-sm px-5 py-4 font-pixel text-xl leading-8 max-md:order-1 sm:text-2xl sm:leading-9">
              Star this repo and share it with friends if you ship something cool.
            </p>
            <div className="max-md:order-3 max-md:text-center md:mt-10">
              <div className="flex flex-wrap justify-center gap-x-8 gap-y-6 px-2 md:justify-start">
                <a href={REPO_URL} target="_blank" rel="noopener noreferrer" onPointerEnter={hop} onFocus={hop} className={cn(pixelButton, "bg-accent text-accent-ink [--pixel-border:var(--accent)]")}>
                  <Star className="size-4" aria-hidden="true" />
                  Star on GitHub
                </a>
                <button type="button" onClick={share} className={cn(pixelButton, "bg-surface text-foreground")}>
                  <span aria-live="polite">{copied ?? "Copy share link"}</span>
                </button>
              </div>
              <p className="mt-5 font-mono text-xs text-muted-foreground">MIT licensed.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
