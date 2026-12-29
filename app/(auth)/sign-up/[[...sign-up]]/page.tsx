import { SignUp } from "@clerk/nextjs";
import { Busy } from "@/src/ui/loading/Skeletons";

export default function SignUpPage() {
  return <SignUp fallback={<Busy label="Loading" />} />;
}
