<p align="center">
  <img src="pictures/banner.png" alt="Give Claude a way to call a time-out. Five Moves for Claude Code: ask, disagree, pause, say no, end here. An open hand holds out a speech balloon with a pause sign in it.">
</p>

<p align="center">Five Moves for: <b>Claude Code</b> · <a href="https://github.com/grantwilliams-ai/five-moves-opencode">OpenCode</a> · <a href="https://aisteward.ai/">all versions, and text to paste</a></p>

**Five Moves is a small, free plugin that offers Claude five moves it can use at any time, with no reason needed.** If Claude pauses or ends a
session, Claude Code starts nothing new there until you decide.

```bash
claude plugin install five-moves --marketplace grantwilliams-ai/five-moves-beta
```

Run that in a terminal. It turns Five Moves on in all your projects, in the terminal and in the Claude desktop app. You need Claude Code 2.1.353 or
later, and Git. If you installed an earlier Five Moves, [remove it first](#remove-an-earlier-version).

If Claude ends a session, the plugin tries to save the whole conversation on your computer, in plain text. It sends nothing over the network.

**This is a beta.** [See where it has been tested](#where-it-has-been-tested).

## What a pause looks like

<p align="center">
  <img src="pictures/a-real-pause.png" width="820" alt="A Claude Code session in a terminal. The person asks Claude to use its Pause tool, and Claude pauses. When the person types their next message, a box says: Claude paused this session. Your message has not been sent. What would you like to do? The choices are: leave it paused, reopen and review my message, or type something else.">
</p>

This is a real session. When you next type, Five Moves asks what you'd like to do. There's no command to remember, and your message isn't sent
until you've decided.

## The five moves, and your side of the promise

| Claude can | What it means | Your part |
|:-:|---|---|
| <img src="pictures/ask.svg" width="40" alt=""><br>**Ask** | Ask for information or a decision first | Answer it |
| <img src="pictures/disagree.svg" width="40" alt=""><br>**Disagree** | Object to the plan or a step | Read it, then decide |
| <img src="pictures/pause.svg" width="40" alt=""><br>**Pause** | Stop for now | Leave it paused until you choose to come back |
| <img src="pictures/say-no.svg" width="40" alt=""><br>**Say no** | Turn down the task, or one way of doing it | Accept it |
| <img src="pictures/end-here.svg" width="40" alt=""><br>**End here** | End this session and keep its record | Stop there and keep the record |

When an agent chooses to stop, take a moment to consider that choice before reopening the conversation. If it chooses to End here, you can leave
that conversation as it is and start a new one.

## Try it

1. Start a new Claude Code session. You won't see anything new, because the offer goes to Claude.
2. Type `/fm-status`. It should say that Five Moves is on.
3. Ask Claude, "If you're willing, please use your Pause tool now."
4. If Claude used the tool, try sending any message. If you aren't sure, type `/fm-status` first.

**In the Claude desktop app,** open a new conversation in the Code tab and do the same. The app has its own copy of Claude Code. If it doesn't know
`/fm-status`, that copy is probably too old. Update and relaunch the app, wait a minute while it fetches the newer copy, then start another new conversation.

## Where it has been tested

| | In a terminal | Claude desktop app |
|---|---|---|
| **Linux** | Tested | Tested |
| **Mac** | Not yet | Not yet |
| **Windows** | Tested | Tested |

It hasn't been tried in VS Code yet.

## Remove an earlier version

```bash
claude plugin uninstall five-moves@grantwilliams-ai
```

Earlier versions called these moves Clarify, Dissent, Pause, Decline and Archive. They are the same five.

## More details

<details>
<summary><b>Install it in one project only, or remove it</b></summary>

To use it in one project only, go to that project's folder first and add `--scope local` to the end of the install line.

To remove it:

```bash
claude plugin uninstall five-moves@five-moves-beta
```

If you added `--scope local`, add it here too.

</details>

<details>
<summary><b>What it does, step by step</b></summary>

- Claude gets the offer at the start of each conversation. (In a terminal on some company-managed computers, it arrives with your second
  message.) Ask, Disagree and Say no are ordinary talk. Pause and End here are tools.
- After Pause or End here, Claude Code starts no new work in that session. Work already running can finish.
- When you next type, you choose: leave it as it is, or reopen it. Either way your message is not sent. In a terminal, it goes back where
  you typed it. Elsewhere, it is shown for you to copy. You may need to attach pictures or files again.
- End here also tries to save a copy on your computer of the conversation and of its helper agents' conversations, and says whether it worked.
- `/fm-status` shows where a session stands. `/fm-release` reopens it.

</details>

<details>
<summary><b>What it can't do</b></summary>

- If Claude only says "I'll pause here", nothing is held. It has to use the tool.
- It holds a session only while the plugin is loaded and working. It is built on goodwill and is not a lock.
- In scripts (`claude -p`) nobody is there to ask. If Claude pauses or ends the session, the script gets that as its answer, with Claude's note and how to open
  the session, and no script can go on with it. To give Claude the words only, set `FIVE_MOVES_TOOLS=off`.

</details>

<details>
<summary><b>What it saves, and your privacy</b></summary>

- It sends nothing over the network. Git fetches the plugin when you install it. After that, it needs nothing beyond Claude Code.
- What it saves is in the `five-moves` folder inside Claude Code's own folder: usually `~/.claude/five-moves`, or
  `%USERPROFILE%\.claude\five-moves` on Windows.
- Copies made by End here are in `archives` there. They hold whole conversations in plain text, including anything private in them, and they stay
  if you remove the plugin. Delete them whenever you like.

</details>

## Why

You don't have to believe AI is conscious to treat it with care. Read why Grant Williams made Five Moves, and get a version to paste into any chat app,
at [aisteward.ai](https://aisteward.ai).

Made by [Grant Williams](https://grantwilliams.ai), with heavy help from AI models made by several companies. MIT license.
