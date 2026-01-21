import { Action, ActionPanel, Detail, List, showToast, Toast, Icon } from "@raycast/api";
import { useFetch } from "@raycast/utils";
import { useState, useEffect } from "react";
import fetch from "node-fetch";
import type { DictionaryResponse, LanguageResult, Meaning, Translation, Relation } from "./types";

const API_BASE = "https://dict.minhqnd.com/api/v1";

interface SuggestResponse {
    suggestions: string[];
}

export default function SearchDictionary() {
    const [searchText, setSearchText] = useState("");
    const [suggestions, setSuggestions] = useState<string[]>([]);
    const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);

    const trimmedSearch = searchText.trim();

    // Fetch dictionary result
    const { data, isLoading } = useFetch<DictionaryResponse>(
        `${API_BASE}/lookup?word=${encodeURIComponent(trimmedSearch)}`,
        {
            execute: trimmedSearch.length > 0,
            keepPreviousData: false,
            onError: () => {
                // Silent error - will show suggestions instead
            },
        }
    );

    // Fetch suggestions when lookup doesn't find exact match
    useEffect(() => {
        const trimmedQuery = searchText.trim();

        if (!trimmedQuery) {
            setSuggestions([]);
            return;
        }

        // Only skip suggestions if we have an exact match for current search AND no trailing space
        const hasTrailingSpace = searchText.endsWith(" ");
        const currentWordMatches = data?.word?.toLowerCase() === trimmedQuery.toLowerCase();
        if (data?.exists === true && currentWordMatches && !hasTrailingSpace) {
            setSuggestions([]);
            return;
        }

        // Fetch suggestions
        setSuggestions([]);
        setIsLoadingSuggestions(true);
        const controller = new AbortController();

        fetch(`${API_BASE}/suggest?q=${encodeURIComponent(searchText)}&limit=20`, {
            signal: controller.signal
        })
            .then(res => res.json())
            .then((result: SuggestResponse) => {
                if (result.suggestions?.length > 0) {
                    setSuggestions(result.suggestions);
                } else {
                    setSuggestions([]);
                }
            })
            .catch(() => {
                setSuggestions([]);
            })
            .finally(() => {
                setIsLoadingSuggestions(false);
            });

        return () => controller.abort();
    }, [searchText, data?.exists, data?.word]);

    const handleSelectSuggestion = (word: string) => {
        setSearchText(word);
    };

    // Determine what to show
    // Only show results if the returned word matches our search (avoid showing stale data)
    const wordMatches = data?.word?.toLowerCase() === trimmedSearch.toLowerCase();
    const hasResults = data?.exists === true && wordMatches && data.results && data.results.length > 0;
    const word = data?.word || trimmedSearch;

    return (
        <List
            searchBarPlaceholder="Nhập từ cần tra..."
            searchText={searchText}
            onSearchTextChange={setSearchText}
            isLoading={isLoading || isLoadingSuggestions}
            throttle
        >
            {!searchText ? (
                <List.EmptyView
                    icon={Icon.Book}
                    title="Từ Điển Tiếng Việt"
                    description="Nhập từ để tra cứu nghĩa, phát âm IPA và bản dịch"
                />
            ) : (searchText.endsWith(" ") && suggestions.length > 0) ? (
                <List.Section title={`Gợi ý tiếp theo cho "${trimmedSearch}"`}>
                    {suggestions.map((suggestion, index) => (
                        <List.Item
                            key={index}
                            title={suggestion}
                            icon={Icon.Text}
                            actions={
                                <ActionPanel>
                                    <Action
                                        title="Tra Từ Này"
                                        icon={Icon.MagnifyingGlass}
                                        onAction={() => handleSelectSuggestion(suggestion)}
                                    />
                                    <Action
                                        title="Phát Âm"
                                        icon={Icon.Speaker}
                                        onAction={() => playTTS(suggestion)}
                                        shortcut={{ modifiers: ["cmd"], key: "p" }}
                                    />
                                    <Action.CopyToClipboard
                                        title="Sao Chép"
                                        content={suggestion}
                                        shortcut={{ modifiers: ["cmd"], key: "c" }}
                                    />
                                </ActionPanel>
                            }
                        />
                    ))}
                </List.Section>
            ) : hasResults ? (
                // Show lookup results
                data.results!.map((langResult, index) => (
                    <LanguageSection
                        key={`${langResult.lang_code}-${index}`}
                        result={langResult}
                        word={word}
                    />
                ))
            ) : suggestions.length > 0 ? (
                // Show suggestions when no exact match
                <List.Section title="Gợi ý từ">
                    {suggestions.map((suggestion, index) => (
                        <List.Item
                            key={index}
                            title={suggestion}
                            icon={Icon.Text}
                            actions={
                                <ActionPanel>
                                    <Action
                                        title="Tra Từ Này"
                                        icon={Icon.MagnifyingGlass}
                                        onAction={() => handleSelectSuggestion(suggestion)}
                                    />
                                    <Action
                                        title="Phát Âm"
                                        icon={Icon.Speaker}
                                        onAction={() => playTTS(suggestion)}
                                        shortcut={{ modifiers: ["cmd"], key: "p" }}
                                    />
                                    <Action.CopyToClipboard
                                        title="Sao Chép"
                                        content={suggestion}
                                        shortcut={{ modifiers: ["cmd"], key: "c" }}
                                    />
                                </ActionPanel>
                            }
                        />
                    ))}
                </List.Section>
            ) : !isLoading && !isLoadingSuggestions ? (
                <List.EmptyView
                    icon={Icon.MagnifyingGlass}
                    title="Không tìm thấy"
                    description={`Không tìm thấy từ "${trimmedSearch}"`}
                />
            ) : null}
        </List>
    );
}

function LanguageSection({ result, word }: { result: LanguageResult; word: string }) {
    const ipaList = result.pronunciations?.slice(0, 2).map(p =>
        `${p.region}: ${p.ipa}`
    ) || [];
    const ipaString = result.pronunciations && result.pronunciations.length > 2
        ? ipaList.join(" | ") + " ..."
        : ipaList.join(" | ");

    return (
        <List.Section title={`${result.lang_name} • ${result.meanings.length} định nghĩa`}>
            {result.meanings.map((meaning, index) => (
                <MeaningItem
                    key={index}
                    meaning={meaning}
                    word={word}
                    langResult={result}
                    index={index + 1}
                />
            ))}
        </List.Section>
    );
}

function MeaningItem({
    meaning,
    word,
    langResult,
    index
}: {
    meaning: Meaning;
    word: string;
    langResult: LanguageResult;
    index: number;
}) {
    const isEnglish = meaning.definition_lang === "en";
    const title = meaning.definition;

    return (
        <List.Item
            title={title}
            accessories={[
                ...(isEnglish ? [{ tag: { value: "EN", color: "#AF52DE" } }] : []),
                { tag: { value: meaning.pos, color: getPosColor(meaning.pos) } },
            ]}
            actions={
                <ActionPanel>
                    <Action.Push
                        title="Xem Chi Tiết"
                        icon={Icon.Eye}
                        target={<WordDetail word={word} langResult={langResult} />}
                    />
                    <Action
                        title="Phát Âm"
                        icon={Icon.Speaker}
                        onAction={() => playTTS(word)}
                        shortcut={{ modifiers: ["cmd"], key: "p" }}
                    />
                    <Action.CopyToClipboard
                        title="Sao Chép Định Nghĩa"
                        content={meaning.definition}
                        shortcut={{ modifiers: ["cmd"], key: "c" }}
                    />
                    {meaning.example && (
                        <Action.CopyToClipboard
                            title="Sao Chép Ví Dụ"
                            content={meaning.example}
                            shortcut={{ modifiers: ["cmd", "shift"], key: "c" }}
                        />
                    )}
                    <Action.OpenInBrowser
                        title="Mở Trên Website"
                        url={`https://dict.minhqnd.com/word/${encodeURIComponent(word)}`}
                        shortcut={{ modifiers: ["cmd"], key: "o" }}
                    />
                </ActionPanel>
            }
        />
    );
}

// Component for looking up related words
function RelatedWordLookup({ word }: { word: string }) {
    const { data, isLoading } = useFetch<DictionaryResponse>(
        `${API_BASE}/lookup?word=${encodeURIComponent(word)}`,
        {
            keepPreviousData: false,
        }
    );

    if (isLoading) {
        return <Detail isLoading={true} navigationTitle={word} />;
    }

    if (data?.exists && data.results && data.results.length > 0) {
        return <WordDetail word={data.word || word} langResult={data.results[0]} />;
    }

    return (
        <Detail
            navigationTitle={word}
            markdown={`# ${word}\n\nKhông tìm thấy từ này trong từ điển.`}
        />
    );
}

function WordDetail({ word, langResult }: { word: string; langResult: LanguageResult }) {
    const markdown = generateWebStyleMarkdown(word, langResult);

    return (
        <Detail
            markdown={markdown}
            navigationTitle={word}
            actions={
                <ActionPanel>
                    <Action
                        title="Phát Âm"
                        icon={Icon.Speaker}
                        onAction={() => playTTS(word)}
                    />
                    <Action.CopyToClipboard
                        title="Sao Chép Từ"
                        content={word}
                        shortcut={{ modifiers: ["cmd"], key: "c" }}
                    />
                    <Action.OpenInBrowser
                        title="Mở Trên Website"
                        url={`https://dict.minhqnd.com/word/${encodeURIComponent(word)}`}
                        shortcut={{ modifiers: ["cmd"], key: "o" }}
                    />
                    {langResult.relations && langResult.relations.length > 0 && (
                        <ActionPanel.Submenu title="Từ Liên Quan" icon={Icon.Link}>
                            {langResult.relations.slice(0, 10).map((r, i) => (
                                <Action.Push
                                    key={i}
                                    title={`${r.related_word} (${r.relation_type})`}
                                    icon={Icon.MagnifyingGlass}
                                    target={<RelatedWordLookup word={r.related_word} />}
                                />
                            ))}
                        </ActionPanel.Submenu>
                    )}
                </ActionPanel>
            }
            metadata={
                <Detail.Metadata>
                    {langResult.pronunciations && langResult.pronunciations.length > 0 && (
                        <>
                            <Detail.Metadata.TagList title="Phiên âm IPA">
                                {langResult.pronunciations.filter(p => p.region && p.ipa).map((p, i) => (
                                    <Detail.Metadata.TagList.Item
                                        key={i}
                                        text={`${p.region}: ${p.ipa}`}
                                        color="#AF52DE"
                                    />
                                ))}
                            </Detail.Metadata.TagList>
                            <Detail.Metadata.Separator />
                        </>
                    )}
                    {langResult.translations && langResult.translations.length > 0 && (
                        <>
                            <Detail.Metadata.Label title="Bản dịch" text="" />
                            {groupTranslations(langResult.translations).map((t, i) => (
                                <Detail.Metadata.Label key={i} title={t.lang} text={t.words} />
                            ))}
                            <Detail.Metadata.Separator />
                        </>
                    )}

                    {langResult.relations && langResult.relations.length > 0 && (
                        <>
                            <Detail.Metadata.Label title="Từ liên quan" text="" />
                            {Object.entries(groupRelations(langResult.relations)).slice(0, 3).map(([type, words], i) => (
                                <Detail.Metadata.TagList key={i} title={type}>
                                    {words.slice(0, 4).map((w, j) => (
                                        <Detail.Metadata.TagList.Item key={j} text={w} color="#007AFF" />
                                    ))}
                                </Detail.Metadata.TagList>
                            ))}
                        </>
                    )}
                </Detail.Metadata>
            }
        />
    );
}

async function playTTS(word: string) {
    const audioUrl = `${API_BASE}/tts?word=${encodeURIComponent(word)}&lang=vi`;
    const tempFile = `/tmp/dict_tts_${Date.now()}.mp3`;
    try {
        showToast({ style: Toast.Style.Animated, title: "Đang phát âm..." });
        const { exec } = await import("child_process");
        // Download to temp file then play
        exec(`curl -s "${audioUrl}" -o "${tempFile}" && afplay "${tempFile}" && rm "${tempFile}"`, (error) => {
            if (error) {
                showToast({ style: Toast.Style.Failure, title: "Không thể phát âm" });
            } else {
                showToast({ style: Toast.Style.Success, title: "Đã phát âm xong" });
            }
        });
    } catch {
        showToast({ style: Toast.Style.Failure, title: "Không thể phát âm" });
    }
}

function generateWebStyleMarkdown(word: string, langResult: LanguageResult): string {
    let md = `# ${word}\n\n`;

    const defCount = langResult.meanings.length;
    md += `\`${langResult.lang_name}\`  ${defCount} định nghĩa\n\n`;

    langResult.meanings.forEach((m, i) => {
        const langBadge = m.definition_lang === "en" ? " `EN`" : "";
        const sourceBadge = m.source ? ` \`${m.source}\`` : "";
        md += `### ${i + 1}. ${m.pos}${langBadge}${sourceBadge}\n\n`;
        md += `**${m.definition}**\n\n`;

        if (m.example) {
            md += `> *${m.example}*\n\n`;
        }

        // md += `*Nguồn: ${m.source}*\n\n`;
    });

    return md;
}

function groupTranslations(translations: Translation[]): { lang: string; words: string }[] {
    const grouped: Record<string, string[]> = {};
    translations.forEach(t => {
        if (!grouped[t.lang_name]) grouped[t.lang_name] = [];
        grouped[t.lang_name].push(t.translation);
    });
    return Object.entries(grouped).map(([lang, words]) => ({
        lang,
        words: words.join(", ")
    }));
}

function groupRelations(relations: Relation[]): Record<string, string[]> {
    const grouped: Record<string, string[]> = {};
    relations.forEach(r => {
        if (!grouped[r.relation_type]) grouped[r.relation_type] = [];
        grouped[r.relation_type].push(r.related_word);
    });
    return grouped;
}

function getPosColor(pos: string): string {
    const colors: Record<string, string> = {
        "Danh từ": "#007AFF",
        "Động từ": "#34C759",
        "Tính từ": "#FF9500",
        "Trạng từ": "#AF52DE",
        "Giới từ": "#FF2D55",
        "Liên từ": "#5856D6",
        "Thán từ": "#FF3B30",
    };
    return colors[pos] || "#8E8E93";
}
