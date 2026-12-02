"use client"

import * as React from "react"
import { CheckIcon, CircleIcon, EyeIcon, EyeOffIcon } from "lucide-react"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { passwordRules } from "@/schemas/auth.schemas"
import { cn } from "@/lib/utils"

interface PasswordInputProps
  extends Omit<React.ComponentProps<"input">, "type"> {
  invalid?: boolean
  showStrengthChecklist?: boolean
  currentValue?: string
}

export const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  function PasswordInput(
    { invalid, showStrengthChecklist = false, currentValue, className, ...props },
    ref,
  ) {
    const [visible, setVisible] = React.useState(false)
    const checklistValue =
      currentValue ?? (typeof props.value === "string" ? props.value : "")

    return (
      <div className="flex flex-col gap-2">
        <InputGroup className={className}>
          <InputGroupInput
            ref={ref}
            {...props}
            type={visible ? "text" : "password"}
            aria-invalid={invalid ? true : undefined}
          />
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              size="icon-xs"
              aria-label={visible ? "Hide password" : "Show password"}
              onClick={() => setVisible((prev) => !prev)}
              disabled={props.disabled}
            >
              {visible ? (
                <EyeOffIcon aria-hidden="true" />
              ) : (
                <EyeIcon aria-hidden="true" />
              )}
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>

        {showStrengthChecklist && checklistValue.length > 0 && (
          <ul
            className="grid grid-cols-1 gap-1 pt-1 text-xs sm:grid-cols-2"
            aria-label="Password requirements"
          >
            {passwordRules.map((rule) => {
              const passed = rule.test(checklistValue)
              return (
                <li
                  key={rule.id}
                  className={cn(
                    "flex items-center gap-1.5 transition-colors",
                    passed ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {passed ? (
                    <CheckIcon
                      className="size-3.5 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                  ) : (
                    <CircleIcon
                      className="size-3 shrink-0 opacity-50"
                      aria-hidden="true"
                    />
                  )}
                  <span>{rule.label}</span>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    )
  },
)
