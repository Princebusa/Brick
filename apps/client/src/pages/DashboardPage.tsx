import { PromptBox } from "@/components/PromptBox"

export function DashboardPage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-12">
      <h1 className="mb-6 font-heading text-3xl font-semibold tracking-tight">
        What should we build?
      </h1>
      <PromptBox
        onSubmit={(prompt) => {
          console.log(prompt)
        }}
      />
    </div>
  )
}
