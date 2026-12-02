"use client";

import { useTransition } from "react";
import { updateMemberRole } from "@/app/actions/settings";
import type { Role } from "@/generated/prisma/enums";
import { ROLE_LABEL } from "@/lib/labels";

const ROLES: Role[] = ["ADMIN", "MEMBER", "VIEWER"];

export function RoleSelect({
  memberId,
  role,
  disabled = false,
}: {
  memberId: string;
  role: Role;
  disabled?: boolean;
}) {
  const [pending, startTransition] = useTransition();

  const onChange = (nextRole: string) => {
    const formData = new FormData();
    formData.set("id", memberId);
    formData.set("role", nextRole);
    startTransition(() => {
      void updateMemberRole(formData);
    });
  };

  return (
    <select
      defaultValue={role}
      onChange={(event) => onChange(event.target.value)}
      disabled={disabled || pending}
      aria-label="Permissão do membro"
      className="field w-36 py-1 text-[11px]"
    >
      {ROLES.map((item) => (
        <option key={item} value={item}>
          {ROLE_LABEL[item]}
        </option>
      ))}
    </select>
  );
}
