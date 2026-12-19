import type { Metadata } from "next";
import { AuthPage } from "../auth-page";

export const metadata: Metadata = {
  title: "Log in · Event Platform",
};

export default function LoginPage() {
  return <AuthPage mode="login" />;
}
