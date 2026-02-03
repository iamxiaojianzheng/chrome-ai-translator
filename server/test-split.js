/**
 * 测试智能拆分逻辑
 */

function smartSplit(text, maxSize) {
    const results = [];
    const paraParts = text.split(/(\n+)/);
    
    let currentChunk = "";
    let currentTail = "";

    for (let i = 0; i < paraParts.length; i++) {
        const part = paraParts[i];
        if (!part) continue;

        if (part.startsWith('\n')) {
            if (currentChunk) {
                currentTail += part;
            } else if (results.length > 0) {
                results[results.length - 1].tail += part;
            }
            continue;
        }

        if ((currentChunk.length + currentTail.length + part.length) <= maxSize) {
            currentChunk += currentTail + part;
            currentTail = "";
        } else {
            if (currentChunk) {
                results.push({ text: currentChunk, tail: currentTail });
                currentChunk = "";
                currentTail = "";
            }

            if (part.length > maxSize) {
                const sentParts = part.split(/([。！？\.!\?]+\s*)/);
                for (let j = 0; j < sentParts.length; j++) {
                    const sPart = sentParts[j];
                    if (!sPart) continue;

                    if ((currentChunk.length + currentTail.length + sPart.length) <= maxSize) {
                        currentChunk += currentTail + sPart;
                        currentTail = "";
                    } else {
                        if (currentChunk) {
                            results.push({ text: currentChunk, tail: currentTail });
                            currentChunk = "";
                            currentTail = "";
                        }

                        if (sPart.length > maxSize) {
                            let temp = sPart;
                            while (temp.length > maxSize) {
                                results.push({ text: temp.substring(0, maxSize), tail: "" });
                                temp = temp.substring(maxSize);
                            }
                            currentChunk = temp;
                        } else {
                            currentChunk = sPart;
                        }
                    }
                }
            } else {
                currentChunk = part;
            }
        }
    }

    if (currentChunk) {
        results.push({ text: currentChunk, tail: currentTail });
    }

    return results;
}

function runTest(name, text, maxSize) {
    console.log(`Running Test: ${name}`);
    const results = smartSplit(text, maxSize);
    
    let combined = "";
    results.forEach(r => {
        combined += r.text + r.tail;
    });

    if (combined === text) {
        console.log(`✅ Success: Original string restored exactly.`);
    } else {
        console.error(`❌ Failure: Original string NOT restored.`);
        console.log(`Original length: ${text.length}`);
        console.log(`Combined length: ${combined.length}`);
    }
    
    console.log(`Segments: ${results.length}`);
    results.forEach((r, i) => {
        console.log(`  [${i}] Len: ${r.text.length}, Tail: ${JSON.stringify(r.tail)}`);
    });
    console.log('---');
}

// Case 1: Multiple paragraphs
runTest("Multi-Paragraph", "Paragraph 1\n\nParagraph 2\nParagraph 3", 15);

// Case 2: Long sentence exceeding maxSize
runTest("Long Sentence", "This is a very long sentence that exceeds the maximum size easily.", 10);

// Case 3: Mixed content
runTest("Mixed Content", "Short.\nNext line is very long indeed and has many words.\n\nEnd.", 20);

// Case 4: Chinese text
runTest("Chinese Text", "你好。这是一个测试。\n\n另一段内容，包含很多句子。这里是第二句。这里是第三句。", 10);
