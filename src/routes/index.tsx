import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BarChart3,
  CreditCard,
  FileDown,
  PiggyBank,
  ShieldCheck,
  Sparkle,
  Target,
  Wallet,
} from "lucide-react";

import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SaasFin — Controle financeiro pessoal e familiar" },
      {
        name: "description",
        content:
          "Dashboards, orçamento por categoria, cartões, parcelamentos, investimentos, metas e relatórios exportáveis em PDF, Excel, CSV e JSON.",
      },
      { property: "og:title", content: "SaasFin — Controle financeiro pessoal e familiar" },
      {
        property: "og:description",
        content: "Entenda sua vida financeira em um painel só: receitas, despesas e patrimônio.",
      },
    ],
  }),
  component: Index,
});

const features = [
  {
    icon: BarChart3,
    title: "Dashboard analítico",
    text: "Receitas, despesas, saldo, patrimônio e evolução mensal.",
  },
  {
    icon: CreditCard,
    title: "Cartões e parcelas",
    text: "Fatura, limite disponível e compromissos futuros.",
  },
  {
    icon: PiggyBank,
    title: "Investimentos",
    text: "Carteira, aportes, rendimento e rentabilidade.",
  },
  {
    icon: Target,
    title: "Metas e orçamento",
    text: "Limites por categoria e progresso das suas metas.",
  },
  {
    icon: FileDown,
    title: "Relatórios",
    text: "Exportação em PDF, Excel, CSV e JSON com impressão.",
  },
  {
    icon: Wallet,
    title: "Contas e transferências",
    text: "Saldos por conta sem distorcer receitas e despesas.",
  },
];

/** Prévia do produto feita só com CSS: sem imagens externas, sem dados reais. */
function ProductPreview() {
  const bars = [40, 62, 48, 75, 58, 88];
  return (
    <div aria-hidden className="surface-panel w-full max-w-md rotate-1 p-5 shadow-pop sm:p-6">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-muted-foreground">Saldo do mês</p>
        <span className="rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-medium text-success-soft-foreground">
          +12% vs. anterior
        </span>
      </div>
      <p className="text-numeric mt-2 text-4xl font-semibold text-success">R$ 2.480,00</p>
      <div className="mt-6 flex h-28 items-end gap-2">
        {bars.map((height, i) => (
          <div key={i} className="flex h-full flex-1 flex-col justify-end gap-1">
            <div className="rounded-t-md bg-chart-2" style={{ height: `${height}%` }} />
            <div className="rounded-t-md bg-chart-4/80" style={{ height: `${height * 0.55}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-5 space-y-3">
        {[
          ["Mercado", "w-3/4"],
          ["Transporte", "w-1/2"],
          ["Lazer", "w-1/3"],
        ].map(([label, width]) => (
          <div key={label}>
            <div className="mb-1 flex justify-between text-xs text-muted-foreground">
              <span>{label}</span>
            </div>
            <div className="h-1.5 rounded-full bg-muted">
              <div className={`h-full rounded-full bg-brand ${width}`} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Index() {
  return (
    <main className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-2.5 text-brand">
          <span className="flex size-9 items-center justify-center rounded-lg bg-brand text-brand-foreground">
            <Wallet className="size-5" aria-hidden />
          </span>
          <span className="font-display text-xl font-semibold">SaasFin</span>
        </div>
        <Button asChild variant="outline">
          <Link to="/auth">Entrar</Link>
        </Button>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 pt-10 pb-20 lg:grid-cols-[1.1fr_0.9fr] lg:pt-16">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-secondary px-3 py-1 text-sm font-medium text-secondary-foreground">
            <Sparkle className="size-3.5" aria-hidden /> Controle financeiro pessoal e familiar
          </p>
          <h1 className="mt-6 text-4xl leading-[1.1] font-semibold text-foreground sm:text-5xl lg:text-6xl">
            Sua vida financeira em um painel que responde às perguntas certas.
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground">
            Quanto ganhei, quanto gastei, quanto sobrou e quanto falta para as suas metas — com
            dados reais, salvos com segurança e exportáveis.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Button asChild size="lg">
              <Link to="/auth">
                Começar agora <ArrowRight aria-hidden />
              </Link>
            </Button>
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <ShieldCheck className="size-4 text-brand" aria-hidden /> Seus dados são só seus
            </p>
          </div>
        </div>
        <div className="flex justify-center lg:justify-end">
          <ProductPreview />
        </div>
      </section>

      <section className="border-y border-border bg-card/60">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <h2 className="max-w-xl text-2xl font-semibold sm:text-3xl">
            Tudo o que você precisa para organizar o dinheiro
          </h2>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => (
              <article key={feature.title} className="surface-panel surface-interactive p-6">
                <span className="flex size-10 items-center justify-center rounded-lg bg-secondary text-brand">
                  <feature.icon className="size-5" aria-hidden />
                </span>
                <h3 className="mt-4 text-lg font-semibold">{feature.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{feature.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-20 text-center">
        <h2 className="text-2xl font-semibold sm:text-3xl">
          Chegou a hora de organizar o dinheiro.
        </h2>
        <p className="mx-auto mt-3 max-w-md text-muted-foreground">
          Crie sua conta em menos de um minuto e comece pelo primeiro lançamento.
        </p>
        <Button asChild size="lg" className="mt-8">
          <Link to="/auth">
            Criar minha conta <ArrowRight aria-hidden />
          </Link>
        </Button>
      </section>

      <footer className="border-t border-border px-6 py-6 text-center text-sm text-muted-foreground">
        © {new Date().getFullYear()} SaasFin. Todos os direitos reservados. Pedro Ithallo Souza.
      </footer>
    </main>
  );
}
