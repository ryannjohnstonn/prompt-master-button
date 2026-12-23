# Prompt Master

A Claude Code mod that turns your rough prompt into a better one before you send it. It adds a **✨ Prompt Master** button right above the message box.

**Before**

> make me a website for my lawn buisness, needs to look good and get ppl to call

**After**

> Build me a website for my lawn business. It should look good, and its main goal is to get people to call me, so make the phone number prominent and easy to tap on a phone, with clear "call now" buttons.
>
> Before you start, ask me for my business name, phone number, service area and the services I offer. Don't make up any of these, or any reviews, prices or claims about the business. For design and layout, choose what you think works best and tell me what you assumed.

## Install

### Terminal

Type this at the prompt inside Claude Code:

```
/plugin install prompt-master --marketplace ryannjohnstonn/prompt-master-button
```

Press `y` to add the marketplace, then Enter to install it for your user.

Or run this from your shell:

```
claude plugin install prompt-master --marketplace ryannjohnstonn/prompt-master-button
```

### Desktop app

1. Click **+** next to the prompt box, then **Plugins**.
2. Choose **Add marketplace** and enter `ryannjohnstonn/prompt-master-button`.
3. Click **Add plugin**.

## Use

1. Type a rough prompt.
2. Click **✨ Prompt Master**. The better version replaces your text. Nothing is sent.
3. Read it, then send it. Click **Undo** to get your original back.

If the button can't read your message box, use the command instead:

```
/prompt-master make me a website for my lawn business
```

## Good to know

- **It uses your Claude usage.** Each rewrite is one call to Claude Sonnet.
- **What it reads:** the text in your message box and up to four recent messages from the chat, so it knows what "it" or "that" means. Both go to Claude through your own session and nowhere else.
- **It won't overwrite you.** If you edit the box during a rewrite, your text stays.
- **Read before you send.** A rewrite can shift your meaning.
- **Why it isn't next to the +:** mods can't add buttons inside the message box.

## Change how it rewrites

The rules are in [`hooks/rules.ts`](hooks/rules.ts). The model is set by `MODEL` in [`hooks/register.tsx`](hooks/register.tsx).

To try your changes, run these from the repo folder:

```
claude plugin validate .
claude plugin test .
claude --plugin-dir .
```
