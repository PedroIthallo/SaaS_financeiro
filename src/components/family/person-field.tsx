import { Field } from "@/components/ui-kit/form-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { usePeople } from "@/lib/api/people";

/** Escolha do responsável. Só aparece quando a conta tem mais de uma pessoa. */
export function PersonField({
  value,
  onChange,
  label = "De quem é?",
  hint,
}: {
  value: string;
  onChange: (id: string) => void;
  label?: string;
  hint?: string;
}) {
  const { people, meId, hasFamily, nameOf } = usePeople();
  if (!hasFamily) return null;
  return (
    <Field label={label} {...(hint ? { hint } : {})}>
      <Select value={value || meId} onValueChange={onChange}>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {people.map((person) => (
            <SelectItem key={person.id} value={person.id}>
              {nameOf(person.id)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

/** Etiqueta com o nome do responsável, para listas. Some quando só há uma pessoa. */
export function PersonBadge({ id }: { id: string | null | undefined }) {
  const { hasFamily, nameOf, meId } = usePeople();
  if (!hasFamily || !id) return null;
  return (
    <span
      className={
        id === meId
          ? "inline-flex rounded-full bg-brand/15 px-2 py-0.5 text-xs font-medium text-brand"
          : "inline-flex rounded-full bg-info-soft px-2 py-0.5 text-xs font-medium text-info-soft-foreground"
      }
    >
      {nameOf(id)}
    </span>
  );
}
