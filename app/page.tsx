import EscudoIAApp, { type EscudoIAUser } from "@/components/escudoia-app";

const demoUser: EscudoIAUser = {
  id: "public-demo",
  email: "visitante@escudoia.app",
  displayName: "Visitante",
  emailConfirmed: false,
};

export default function HomePage() {
  return <EscudoIAApp user={demoUser} />;
}
