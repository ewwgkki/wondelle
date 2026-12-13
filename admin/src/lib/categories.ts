import { supabase, type Category } from "../supabase";

export async function fetchCategories(): Promise<Category[]> {
  const { data, error } = await supabase.from("categories").select("id, name").order("name");
  if (error) throw new Error(error.message);
  return (data ?? []) as Category[];
}
