import hero from "@/assets/hero.png"
import { PromptBox } from "@/components/PromptBox"

export function HomePage() {
  return (
    <div className="relative mx-auto flex h-[100vh] w-full flex-col items-center px-4 py-24 text-center">
      <div className="absolute inset-0 top-0 left-0 h-full w-full">
        <img className="h-full w-full object-cover object-bottom" src={hero} alt="Hero" />
      </div>

      <div className="relative z-10 flex h-full w-full flex-col items-center justify-end pb-16">
        <h1 className="mb-6 font-heading text-3xl font-semibold tracking-tight text-white sm:text-4xl">
          Ready to build?
        </h1>

        <PromptBox
          onSubmit={(prompt) => {
            console.log(prompt)
          }}
        />
      </div>
    </div>
  )
}
