"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { Field, FormError, FormSuccess } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { api, errorMessage } from "@/lib/api";
import { safeNext } from "@/lib/navigation";

/** Avisos después de eliminar algo (texto fijo: del link solo se toma la clave). */
const NOTICES: Record<string, string> = {
  "cuenta-eliminada": "Eliminamos tu cuenta. Te enviamos una confirmación por email.",
  "organizacion-eliminada":
    "Eliminamos la organización con todos sus datos. Si pertenecés a otras organizaciones, podés ingresar para seguir con ellas; si no, también eliminamos tu cuenta.",
};

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("siguiente"));
  const aviso = params.get("aviso") ?? "";
  const notice = Object.hasOwn(NOTICES, aviso) ? NOTICES[aviso]! : null;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const res = await api<{ mfaRequired?: boolean }>("/auth/login", { body: { email, password } });
      if (res.mfaRequired) {
        router.push(`/ingresar/verificacion?siguiente=${encodeURIComponent(next)}`);
      } else {
        // Recarga completa: el área autenticada arranca limpia con la sesión nueva.
        window.location.assign(next);
      }
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle as="h1" className="text-xl">Ingresar</CardTitle>
        <CardDescription>Accedé a las evaluaciones de tu organización.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="grid gap-4" noValidate={false}>
          <FormSuccess message={error ? null : notice} />
          <FormError message={error} />
          <Field id="email" label="Email">
            <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field id="password" label="Contraseña">
            <Link href="/olvide-contrasena" className="justify-self-end text-xs text-primary hover:underline">
              ¿Olvidaste tu contraseña?
            </Link>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <Button type="submit" disabled={pending}>
            {pending ? "Ingresando…" : "Ingresar"}
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            ¿No tenés cuenta?{" "}
            <Link href="/registro" className="font-medium text-primary hover:underline">
              Registrá tu organización
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
