fn main() {
    // sqlx::migrate! embeds SQL at compile time. New files must invalidate
    // the existing kee-store artifact even on incremental developer builds.
    println!("cargo:rerun-if-changed=../../migrations");
}
