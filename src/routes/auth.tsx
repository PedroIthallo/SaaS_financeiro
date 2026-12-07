import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Check, Eye, EyeOff, Loader2, Wallet } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Entrar — SaasFin" },
      { name: "description", content: "Acesse sua conta SaasFin e controle suas finanças." },
      { property: "og:title", content: "Entrar — SaasFin" },
      { property: "og:description", content: "Acesse seu painel financeiro pessoal." },
    ],
  }),
  component: AuthPage,
});

const credentialsSchema = z.object({
  email: z.string().trim().email("E-mail inválido").max(255),
  password: z.string().min(8, "A senha deve ter ao menos 8 caracteres").max(72),
});

function AuthPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/dashboard", replace: true });
    });
  }, [navigate]);

  const validate = () => {
    const parsed = credentialsSchema.safeParse({ email, password });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Dados inválidos");
      return null;
    }
    return parsed.data;
  };

  async function handleSignIn(event: React.FormEvent) {
    event.preventDefault();
    const data = validate();
    if (!data) return;
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword(data);
    setLoading(false);
    if (error) {
      toast.error("Não foi possível entrar. Verifique e-mail e senha.");
      return;
    }
    navigate({ to: "/dashboard", replace: true });
  }

  async function handleSignUp(event: React.FormEvent) {
    event.preventDefault();
    const data = validate();
    if (!data) return;
    setLoading(true);
    const { data: result, error } = await supabase.auth.signUp({
      ...data,
      options: {
        emailRedirectTo: `${window.location.origin}/dashboard`,
        data: { full_name: fullName.trim().slice(0, 100) },
      },
    });
    setLoading(false);
    if (error) {
      const raw = error.message.toLowerCase();
      const message = raw.includes("already")
        ? "E-mail já cadastrado. Faça login."
        : raw.includes("weak") || raw.includes("pwned")
          ? "Essa senha é muito comum. Escolha uma senha mais forte (misture letras, números e símbolos)."
          : raw.includes("invalid") && raw.includes("email")
            ? "E-mail inválido. Confira o endereço digitado."
            : raw.includes("rate") || raw.includes("limit")
              ? "Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente."
              : error.message;
      toast.error(message);
      return;
    }
    if (!result.session) {
      toast.success("Conta criada! Confirme o e-mail que enviamos para acessar o painel.");
      return;
    }
    toast.success("Conta criada! Você já pode usar o painel.");
    navigate({ to: "/dashboard", replace: true });
  }

  async function handleGoogle() {
    setLoading(true);
    // Domínios do Lovable usam o broker deles (/~oauth). Em qualquer outro
    // domínio (ex.: Vercel) o login usa o OAuth nativo do Supabase.
    const host = window.location.hostname;
    const onLovable = /(^|\.)(lovable\.app|lovable\.dev|lovableproject\.com)$/.test(host);

    if (!onLovable) {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/dashboard` },
      });
      if (error) {
        setLoading(false);
        toast.error("Não foi possível entrar com o Google.");
      }
      return;
    }

    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });
    if (result.error) {
      setLoading(false);
      toast.error("Não foi possível entrar com o Google.");
      return;
    }
    if (result.redirected) return;
    navigate({ to: "/dashboard", replace: true });
  }

  async function handleReset() {
    const parsed = z.string().email().safeParse(email.trim());
    if (!parsed.success) {
      toast.error("Informe seu e-mail para recuperar a senha.");
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, {
      redirectTo: `${window.location.origin}/auth`,
    });
    if (error) toast.error("Não foi possível enviar o e-mail.");
    else toast.success("Enviamos as instruções para seu e-mail.");
  }

  const strength = passwordStrength(password);

  const passwordToggle = (
    <button
      type="button"
      onClick={() => setShowPassword((v) => !v)}
      aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
      className="absolute top-1/2 right-2 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground"
    >
      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
    </button>
  );

  return (
    <main className="grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      <aside className="relative hidden flex-col justify-between bg-sidebar p-12 text-sidebar-foreground lg:flex">
        <Link to="/" className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
            <Wallet className="size-5" aria-hidden />
          </span>
          <span className="font-display text-xl font-semibold">SaasFin</span>
        </Link>
        <div>
          <h2 className="max-w-md text-3xl leading-tight font-semibold text-sidebar-accent-foreground">
            Entenda para onde vai o seu dinheiro e decida com calma.
          </h2>
          <ul className="mt-8 space-y-3 text-sidebar-foreground/90">
            {[
              "Receitas, despesas e saldo em um só lugar",
              "Cartões, parcelas e metas sob controle",
              "Relatórios para exportar quando precisar",
            ].map((item) => (
              <li key={item} className="flex items-center gap-3">
                <span className="flex size-5 items-center justify-center rounded-full bg-sidebar-primary text-sidebar-primary-foreground">
                  <Check className="size-3" aria-hidden />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-sidebar-foreground/60">© {new Date().getFullYear()} SaasFin</p>
      </aside>

      <div className="flex items-center justify-center bg-background px-4 py-12">
        <div className="w-full max-w-md">
          <Link
            to="/"
            className="mb-8 flex items-center justify-center gap-2.5 text-brand lg:hidden"
          >
            <span className="flex size-9 items-center justify-center rounded-lg bg-brand text-brand-foreground">
              <Wallet className="size-5" aria-hidden />
            </span>
            <span className="font-display text-xl font-semibold">SaasFin</span>
          </Link>

          <h1 className="text-2xl font-semibold">Bem-vindo(a)</h1>
          <p className="mt-1 mb-6 text-muted-foreground">
            Entre ou crie sua conta para acessar o painel.
          </p>

          <div className="surface-panel p-6">
            <Tabs defaultValue="signin">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="signin">Entrar</TabsTrigger>
                <TabsTrigger value="signup">Criar conta</TabsTrigger>
              </TabsList>

              <TabsContent value="signin" className="mt-6">
                <form className="space-y-4" onSubmit={handleSignIn}>
                  <div className="space-y-2">
                    <Label htmlFor="email">E-mail</Label>
                    <Input
                      id="email"
                      type="email"
                      autoComplete="email"
                      placeholder="voce@email.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="password">Senha</Label>
                    <div className="relative">
                      <Input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="current-password"
                        className="pr-11"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                      />
                      {passwordToggle}
                    </div>
                  </div>
                  <Button type="submit" className="w-full" disabled={loading}>
                    {loading ? <Loader2 className="animate-spin" aria-hidden /> : null}
                    Entrar
                  </Button>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="w-full text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                  >
                    Esqueci minha senha
                  </button>
                </form>
              </TabsContent>

              <TabsContent value="signup" className="mt-6">
                <form className="space-y-4" onSubmit={handleSignUp}>
                  <div className="space-y-2">
                    <Label htmlFor="name">Nome</Label>
                    <Input
                      id="name"
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      maxLength={100}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email-up">E-mail</Label>
                    <Input
                      id="email-up"
                      type="email"
                      autoComplete="email"
                      placeholder="voce@email.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="password-up">Senha</Label>
                    <div className="relative">
                      <Input
                        id="password-up"
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        className="pr-11"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                      />
                      {passwordToggle}
                    </div>
                    <div className="flex gap-1" aria-hidden>
                      {[1, 2, 3, 4].map((step) => (
                        <span
                          key={step}
                          className={`h-1 flex-1 rounded-full ${
                            password && step <= strength.level ? strength.color : "bg-muted"
                          }`}
                        />
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {password ? `Senha ${strength.label}. ` : ""}Mínimo de 8 caracteres.
                    </p>
                  </div>
                  <Button type="submit" className="w-full" disabled={loading}>
                    {loading ? <Loader2 className="animate-spin" aria-hidden /> : null}
                    Criar conta
                  </Button>
                </form>
              </TabsContent>
            </Tabs>

            <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              ou
              <span className="h-px flex-1 bg-border" />
            </div>

            <Button variant="outline" className="w-full" onClick={handleGoogle} disabled={loading}>
              <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
                <path
                  fill="#4285F4"
                  d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.1-4 1.1-3.1 0-5.7-2.1-6.6-4.9H1.4v3.1A12 12 0 0 0 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.4 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.4a12 12 0 0 0 0 10.8l4-3.1Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.4 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8Z"
                />
              </svg>
              Continuar com Google
            </Button>
          </div>
        </div>
      </div>
    </main>
  );
}

function passwordStrength(password: string) {
  let level = 0;
  if (password.length >= 8) level += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) level += 1;
  if (/\d/.test(password)) level += 1;
  if (/[^A-Za-z0-9]/.test(password)) level += 1;
  const labels = ["fraca", "fraca", "razoável", "boa", "forte"] as const;
  const colors = [
    "bg-destructive",
    "bg-destructive",
    "bg-warning",
    "bg-success",
    "bg-success",
  ] as const;
  return { level, label: labels[level] ?? "fraca", color: colors[level] ?? "bg-destructive" };
}
