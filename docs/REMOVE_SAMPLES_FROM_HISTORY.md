# Keeping other people's Tally sample files out of the repository history

**Finding (checked on the current history):** no file from `samples/` has ever been committed; `samples/` is in `.gitignore`. Also no `.env`, no database file, no connection string with a password (`.env.example` only has placeholders) is in the history. The commit author name/email of the developer is in every commit (normal).

If a sample file is ever committed by mistake, do this BEFORE the repo is shared (do not run on a shared repo without telling the team: it rewrites history and everyone must re-clone):

```bash
# 0. Work on a fresh clone and keep a backup of the old repo
git clone --mirror https://github.com/Intellijohn-Labs/thomson.git thomson-backup.git
git clone https://github.com/Intellijohn-Labs/thomson.git thomson-clean && cd thomson-clean

# 1. Install git-filter-repo (pip install git-filter-repo) and remove the folder from ALL commits
git filter-repo --path samples/ --invert-paths
# (for single files: git filter-repo --path path/to/file --invert-paths)

# 2. Check nothing is left
git log --all --name-only --pretty=format: | sort -u | grep -i samples || echo "clean"

# 3. Push the cleaned history (this replaces the old one)
git remote add origin https://github.com/Intellijohn-Labs/thomson.git
git push --force --all && git push --force --tags

# 4. On GitHub: Settings > check forks/PR caches; ask GitHub Support to run garbage collection if the files were public.
# 5. Everyone else: delete their old clone and clone again.
```
If a PASSWORD or KEY was ever committed, removing it from history is not enough: **change that password/key** (Supabase database password, TALLY_API_KEY, etc.).
