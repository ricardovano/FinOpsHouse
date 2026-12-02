import { KeyRound, Plus, ShieldCheck, Trash2, Users, Wallet } from "lucide-react";
import {
  changePassword,
  createMember,
  removeMember,
  updateHousehold,
} from "@/app/actions/settings";
import { RoleSelect } from "./role-select";
import { FormDialog } from "@/components/form-dialog";
import { SubmitButton } from "@/components/submit-button";
import {
  Badge,
  Card,
  PageHeader,
  SectionHeader,
  StatCard,
} from "@/components/ui";
import { canWrite, isAdmin, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatDateBR } from "@/lib/dates";
import { ROLE_LABEL, initials } from "@/lib/labels";
import type { Role } from "@/generated/prisma/enums";

export const metadata = { title: "Ajustes" };

const ROLES: Role[] = ["ADMIN", "MEMBER", "VIEWER"];

export default async function SettingsPage() {
  const session = await requireUser();
  const admin = isAdmin(session.user.role);

  const members = await prisma.user.findMany({
    where: { householdId: session.user.householdId },
    orderBy: { createdAt: "asc" },
  });

  const adminCount = members.filter((member) => member.role === "ADMIN").length;

  return (
    <div>
      <PageHeader
        title="Ajustes"
        subtitle="Casa, membros e segurança do acesso"
      >
        <FormDialog
          trigger={
            <>
              <KeyRound className="h-4 w-4" /> Alterar senha
            </>
          }
          title="Alterar minha senha"
          description="Ao trocar a senha, outras sessões deste membro são encerradas."
          action={changePassword}
          submitLabel="Salvar nova senha"
          triggerClassName="btn btn-ghost"
        >
          <div>
            <label className="label" htmlFor="current-password">
              Senha atual
            </label>
            <input
              id="current-password"
              type="password"
              name="currentPassword"
              className="field"
              autoComplete="current-password"
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="new-password">
              Nova senha
            </label>
            <input
              id="new-password"
              type="password"
              name="newPassword"
              className="field"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="confirm-password">
              Confirmar nova senha
            </label>
            <input
              id="confirm-password"
              type="password"
              name="confirmPassword"
              className="field"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </div>
        </FormDialog>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          label="Membros da casa"
          value={members.length}
          hint={`${members.filter((member) => canWrite(member.role)).length} com permissão de edição`}
          icon={<Users className="h-4 w-4" />}
          tone="brand"
        />
        <StatCard
          label="Administradores"
          value={adminCount}
          hint="Podem gerenciar membros e ajustes"
          icon={<ShieldCheck className="h-4 w-4" />}
          tone="income"
        />
        <StatCard
          label="Casa desde"
          value={formatDateBR(session.household.createdAt)}
          hint={session.household.currency}
          icon={<Wallet className="h-4 w-4" />}
          tone="muted"
        />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <SectionHeader
              title="Membros da família"
              subtitle="Cada pessoa acessa com o próprio e-mail e senha"
              action={
                admin ? (
                  <FormDialog
                    trigger={
                      <>
                        <Plus className="h-3.5 w-3.5" /> Adicionar
                      </>
                    }
                    title="Adicionar membro"
                    description="O novo membro poderá entrar imediatamente com a senha definida."
                    action={createMember}
                    submitLabel="Adicionar membro"
                    triggerClassName="btn btn-ghost px-2.5 py-1.5 text-xs"
                  >
                    <div>
                      <label className="label" htmlFor="member-name">
                        Nome
                      </label>
                      <input
                        id="member-name"
                        name="name"
                        className="field"
                        placeholder="Nome completo"
                        required
                        maxLength={80}
                      />
                    </div>
                    <div>
                      <label className="label" htmlFor="member-email">
                        E-mail
                      </label>
                      <input
                        id="member-email"
                        type="email"
                        name="email"
                        className="field"
                        placeholder="pessoa@casa.com"
                        required
                      />
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="label" htmlFor="member-password">
                          Senha inicial
                        </label>
                        <input
                          id="member-password"
                          type="password"
                          name="password"
                          className="field"
                          minLength={8}
                          autoComplete="new-password"
                          required
                        />
                      </div>
                      <div>
                        <label className="label" htmlFor="member-role">
                          Permissão
                        </label>
                        <select
                          id="member-role"
                          name="role"
                          className="field"
                          defaultValue="MEMBER"
                        >
                          {ROLES.map((role) => (
                            <option key={role} value={role}>
                              {ROLE_LABEL[role]}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="label" htmlFor="member-color">
                        Cor do avatar
                      </label>
                      <input
                        id="member-color"
                        type="color"
                        name="color"
                        defaultValue="#6366f1"
                        className="field h-10 cursor-pointer p-1"
                      />
                    </div>
                  </FormDialog>
                ) : null
              }
            />
            <ul className="divide-y divide-line-soft">
              {members.map((member) => {
                const isSelf = member.id === session.user.id;
                const canRemove =
                  admin &&
                  !isSelf &&
                  !(member.role === "ADMIN" && adminCount <= 1);
                return (
                  <li
                    key={member.id}
                    className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:gap-4"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white"
                        style={{ backgroundColor: member.color }}
                      >
                        {initials(member.name)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-fg">
                          {member.name}
                          {isSelf ? (
                            <span className="ml-1.5 text-[10px] text-brand">
                              (você)
                            </span>
                          ) : null}
                        </p>
                        <p className="truncate text-[10px] text-muted">
                          {member.email}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 sm:justify-end">
                      {admin ? (
                        <RoleSelect
                          memberId={member.id}
                          role={member.role}
                          disabled={isSelf}
                        />
                      ) : (
                        <Badge
                          tone={member.role === "ADMIN" ? "income" : "muted"}
                        >
                          {ROLE_LABEL[member.role]}
                        </Badge>
                      )}
                      {canRemove ? (
                        <form action={removeMember}>
                          <input type="hidden" name="id" value={member.id} />
                          <SubmitButton
                            className="rounded-lg p-1.5 text-muted hover:bg-expense/10 hover:text-expense"
                            title="Remover membro"
                            pendingLabel=""
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </SubmitButton>
                        </form>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
            {!admin ? (
              <p className="border-t border-line-soft px-4 py-3 text-[10px] text-muted">
                Apenas administradores podem adicionar, remover ou alterar
                permissões de membros.
              </p>
            ) : null}
          </Card>

          <Card className="overflow-hidden">
            <SectionHeader
              title="Dados da casa"
              subtitle="Nome exibido no painel e moeda base"
            />
            <div className="p-4">
              <dl className="grid gap-3 sm:grid-cols-2">
                <div>
                  <dt className="text-[10px] uppercase tracking-wider text-muted">
                    Nome
                  </dt>
                  <dd className="mt-0.5 text-sm font-medium text-fg">
                    {session.household.name}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase tracking-wider text-muted">
                    Moeda
                  </dt>
                  <dd className="mt-0.5 text-sm font-medium text-fg">
                    {session.household.currency}
                  </dd>
                </div>
              </dl>
              {admin ? (
                <div className="mt-4">
                  <FormDialog
                    trigger={
                      <>
                        <Wallet className="h-3.5 w-3.5" /> Editar casa
                      </>
                    }
                    title="Editar dados da casa"
                    description="O nome aparece na navegação e nos relatórios."
                    action={updateHousehold}
                    submitLabel="Salvar casa"
                    triggerClassName="btn btn-ghost px-2.5 py-1.5 text-xs"
                  >
                    <div>
                      <label className="label" htmlFor="house-name">
                        Nome da casa
                      </label>
                      <input
                        id="house-name"
                        name="name"
                        className="field"
                        defaultValue={session.household.name}
                        required
                        maxLength={80}
                      />
                    </div>
                    <div>
                      <label className="label" htmlFor="house-currency">
                        Moeda (ISO)
                      </label>
                      <input
                        id="house-currency"
                        name="currency"
                        className="field uppercase"
                        defaultValue={session.household.currency}
                        maxLength={3}
                        minLength={3}
                        required
                      />
                    </div>
                  </FormDialog>
                </div>
              ) : null}
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="overflow-hidden">
            <SectionHeader
              title="Minha conta"
              subtitle="Sessão e segurança"
            />
            <div className="p-4">
              <div className="flex items-center gap-3">
                <span
                  className="flex h-10 w-10 items-center justify-center rounded-full text-xs font-semibold text-white"
                  style={{ backgroundColor: session.user.color }}
                >
                  {initials(session.user.name)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-fg">
                    {session.user.name}
                  </p>
                  <p className="truncate text-[11px] text-muted">
                    {session.user.email}
                  </p>
                </div>
              </div>
              <dl className="mt-4 space-y-2 text-[11px]">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted">Permissão</dt>
                  <dd className="font-medium text-fg">
                    {ROLE_LABEL[session.user.role]}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted">Sessão</dt>
                  <dd className="font-medium text-fg">30 dias</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted">Membro desde</dt>
                  <dd className="font-medium text-fg">
                    {formatDateBR(session.user.createdAt)}
                  </dd>
                </div>
              </dl>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <SectionHeader title="Como os dados são protegidos" />
            <ul className="space-y-3 p-4 text-[11px] leading-relaxed text-muted">
              <li className="flex gap-2">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-income" />
                Senhas protegidas com bcrypt e sessões armazenadas como hash
                SHA-256 em cookie httpOnly.
              </li>
              <li className="flex gap-2">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-income" />
                Todas as consultas são isoladas pela casa do membro autenticado.
              </li>
              <li className="flex gap-2">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-income" />
                Perfis somente leitura não conseguem criar, editar ou importar
                lançamentos.
              </li>
            </ul>
          </Card>

          <Card className="overflow-hidden">
            <SectionHeader title="Sobre o FinOps House" />
            <div className="space-y-2 p-4 text-[11px] text-muted">
              <p>
                Portal financeiro familiar com orçamento, reservas, contas e
                importação de extratos bancários.
              </p>
              <p className="text-muted/70">
                Versão 0.1 · Next.js, Prisma e SQLite · dados de demonstração
                carregados via seed.
              </p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
