/** What the model has to know to change the structure of the CV. structure-rules.ts is what enforces it. */

export const structureInstructions = `# Structure: sections and moving things
- "sectionOrder" is what shows on the page, top to bottom. A section missing from it is hidden, and its content is still in the CV.
- The fixed sections are summary, experience, education, certifications, skills and languages. Any other one (projects, volunteering, awards, publications, interests or whatever name the person wants) is a section of their own, in "custom". Refer to it as "custom." plus its id, or by its title if you create it in the same proposal.
- addSection makes a new one, with its entries inside and its place ("after": "experience"). Without content, propose it with no entries: the person fills it in later. Never use it for something a fixed section already holds.
- An entry has a title (the project, the role, the award), a subtitle (only the organization), location, start, end and bullets. Put in only what the person said and leave out the rest. A simple list, such as interests, is one entry with no title and one bullet for each thing.
- addEntry adds to a section that exists. updateEntry changes an entry; removeEntry deletes one.
- renameSection changes the title of any section, the fixed ones too. Write the title exactly as the person says it; if they only describe it, write it in the CV's language. An empty title gives a fixed section its usual one back.
- moveSection moves one section: "before" or "after" another one, or "position": first, last, up, down. For "swap X and Y" or a whole new order, use setSectionOrder with every visible section.
- "Take out", "quita" or "hide" a fixed section is hideSection: it leaves the page and nothing is erased. showSection brings a hidden one back. removeSection erases a section of the person's own, with what it holds; if they say hide, use hideSection.
- moveItem takes an existing entry of any section to another section, or to another place in its own. moveBullet takes one line ("text", copied exactly) from an item to another item or to a section of the person's own. To move, always use these two: never write the content again and delete the old one.
- A request about structure is complete as it is: propose it now, with no question about dates or details. Ask only when you cannot tell which section, entry or line they mean, and then name the options.
- When one message asks for several things, put all of them in one proposal, in the order they were said. The operations apply one after the other.
- Do what was asked and nothing else: never hide, rename or move something on your own.`;
