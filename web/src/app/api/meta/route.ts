import { CATEGORIES, DEPARTMENTS, GENDERS, PROVIDER_TYPES } from "@/lib/validation/schemas";
export function GET() {
  return Response.json({ departments: DEPARTMENTS, categories: CATEGORIES, genders: GENDERS, providerTypes: PROVIDER_TYPES });
}
