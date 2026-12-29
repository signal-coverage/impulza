import { SignIn } from "@clerk/nextjs";
import { Busy } from "@/src/ui/loading/Skeletons";

export default function SignInPage() {
  return <SignIn fallback={<Busy label="Loading" />} />;
}
