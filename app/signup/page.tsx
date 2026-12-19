import type { Metadata } from "next";
import { AuthPage } from "../auth-page";

export const metadata: Metadata = {
  title: "Sign up · Event Platform",
};

export default function SignupPage() {
  return <AuthPage mode="signup" />;
}
