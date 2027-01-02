# Websplainer

Websplainer shows you a product before it exists. You describe an idea, look at its product page, choose what you want and order it. Only then does a coding agent start to build.

## Start

Type `/websplainer` and your idea in any chat, or open **Websplainer** at the bottom of the chat list. The page belongs to the project of the chat. In the shop you can pick another project.

A model designs the page, which takes one request. You can leave while it works.

## Configure

Choose **Configure** on the page. Every choice changes the preview and your order at once and uses no model. Your choices are saved. Under **Anything else?** you can add wishes in your own words.

**Change page** asks the model for a change or a new design. That is another request and can reset your choices.

## Order

Pick the coding agent next to **Built by**, then press **Buy**. This costs no money, but the agent uses your plan with its provider. It gets the complete specification and works in the folder of the project, not in a separate worktree. A click or Escape skips the animation, and the speaker button turns its sound off.

## Follow the order

The stations move only when the agent really did something: it planned, changed files, ran tests or builds, or finished. **Open chat and logs** leads to the chat with everything the agent did. If it needs an answer or stops, the order says so.

On delivery you see the product itself if it is a web page, the start command, the files that were built, and the result of every test and build that ran. If the agent ran none, the delivery says that too.

## Choose the model for the pages

**Settings → Threads → Websplainer model** sets a model just for product pages. A small, fast one is enough, including a local one from **Settings → Providers**. Without it, the text generation model is used.

## What a page can do

Depesche draws the page itself from the model's description, with no generated images. It runs in a closed frame without access to your files, your accounts, the app or the internet.
