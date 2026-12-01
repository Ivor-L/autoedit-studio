// Retain the existing select event/form contract while rendering a themed anchored menu.
import { Children, Fragment, createContext, isValidElement, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { cx } from "../lib/cx";
import { SettingsMenuSelect, type MenuSelectOption } from "./settings/SettingsMenuSelect";

export const FormSelectLabelContext = createContext<string | undefined>(undefined);

function textOf(value: ReactNode): string {
  return Children.toArray(value).map((node) => typeof node === "string" || typeof node === "number" ? String(node)
    : isValidElement<{ children?: ReactNode }>(node) ? textOf(node.props.children) : "").join("");
}
export function formSelectOptions(children: ReactNode, inheritedDisabled = false): MenuSelectOption[] {
  return Children.toArray(children).flatMap((node) => {
    if (!isValidElement<{ value?: string | number; label?: string; disabled?: boolean; children?: ReactNode }>(node)) return [];
    if (node.type === Fragment || node.type === "optgroup") return formSelectOptions(node.props.children, inheritedDisabled || Boolean(node.props.disabled));
    if (node.type !== "option") return [];
    return [{ id: String(node.props.value ?? textOf(node.props.children)), label: node.props.label ?? textOf(node.props.children), disabled: inheritedDisabled || Boolean(node.props.disabled) }];
  });
}
function requiresNative(children: ReactNode): boolean {
  return Children.toArray(children).some((node) => {
    if (!isValidElement<{ children?: ReactNode }>(node)) return false;
    return node.type === Fragment || node.type === "optgroup" ? requiresNative(node.props.children) : node.type !== "option";
  });
}
export function FormSelect({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  const fieldLabel = useContext(FormSelectLabelContext);
  const backing = useRef<HTMLSelectElement>(null);
  const triggerId = useId();
  const options = formSelectOptions(children);
  const [localValue, setLocalValue] = useState(() => String(props.defaultValue ?? options.find((option) => !option.disabled)?.id ?? ""));
  const value = props.value === undefined ? localValue : String(props.value);
  useEffect(() => {
    const form = backing.current?.form;
    if (!form || props.value !== undefined) return;
    const reset = () => queueMicrotask(() => { if (backing.current?.isConnected) setLocalValue(String(props.defaultValue ?? options.find((option) => !option.disabled)?.id ?? "")); });
    form.addEventListener("reset", reset);
    return () => form.removeEventListener("reset", reset);
  }, [props.value, props.defaultValue, children]);
  // Multiple/list selects are not used in these forms; preserve native semantics when requested.
  if (props.multiple || (props.size ?? 1) > 1 || requiresNative(children)) return <select className={cx("field-select", className)} {...props}>{children}</select>;
  const label = props["aria-label"] ?? fieldLabel ?? props.title ?? "";
  const triggerProps: ButtonHTMLAttributes<HTMLButtonElement> = {
    "aria-labelledby": props["aria-labelledby"], "aria-describedby": props["aria-describedby"],
    "aria-invalid": props["aria-invalid"], "aria-required": props.required || undefined,
    id: props.id ?? triggerId, title: props.title, autoFocus: props.autoFocus, tabIndex: props.tabIndex,
    onFocus: () => backing.current?.dispatchEvent(new FocusEvent("focusin", { bubbles: true })),
    onBlur: () => backing.current?.dispatchEvent(new FocusEvent("focusout", { bubbles: true })),
  };
  return <span className={cx("form-select", className)} data-form-select>
    <SettingsMenuSelect value={value} options={options} label={label} disabled={props.disabled} fullWidth formField
      triggerProps={triggerProps} onChange={(next) => {
        const select = backing.current;
        if (!select || select.disabled || select.closest("fieldset[disabled]")) return;
        select.value = next;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      }} />
    <select {...props} className="form-select-backing" ref={backing} id={undefined} hidden aria-hidden="true" tabIndex={-1} autoFocus={false}
      value={props.value === undefined ? localValue : props.value} defaultValue={undefined}
      onChange={(event) => { if (props.value === undefined) setLocalValue(event.currentTarget.value); props.onChange?.(event); }}>{children}</select>
  </span>;
}
