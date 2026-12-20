module ArchiveTest exposing (suite)

import Archive exposing (Action(..))
import Expect
import Json.Decode as Decode
import Prompt
import Test exposing (Test, describe, test)


suite : Test
suite =
    describe "Interactive README"
        [ test "arrows split over chunks and submit inside the line" <|
            \_ ->
                List.foldl (\chunk ( state, _ ) -> Prompt.feed chunk state)
                    ( Prompt.empty, Nothing )
                    [ "82 2\u{001B}", "[", "D8\u{000D}" ]
                    |> Tuple.second
                    |> Expect.equal (Just "82 82")
        , test "paste never submits or moves into the prefix" <|
            \_ ->
                Prompt.feed "a\u{001B}[H\u{001B}[D\u{0008}" Prompt.empty
                    |> Tuple.first
                    |> Prompt.paste "b\n"
                    |> Prompt.feed "\u{000D}"
                    |> Tuple.second
                    |> Expect.equal (Just "ba")
        , test "the wrapped block follows the draft through history" <|
            \_ ->
                Prompt.feed "fog\u{000D}" Prompt.empty
                    |> Tuple.first
                    |> Prompt.feed "123456789012345\u{001B}[D\u{001B}[A\u{001B}[B"
                    |> Tuple.first
                    |> Prompt.position 20
                    |> Expect.equal ( 1, 1 )
        , test "bounded prompt and suffix deletion" <|
            \_ ->
                Prompt.paste (String.repeat 70 "x") Prompt.empty
                    |> Prompt.feed "\u{001B}[D\u{001B}[3~\u{000D}"
                    |> Tuple.second
                    |> Expect.equal (Just (String.repeat 63 "x"))
        , test "a preset clears a mid-line draft and keeps the submitted query" <|
            \_ ->
                Prompt.feed "fog\u{000D}\ndraft\u{001B}[D" Prompt.empty
                    |> Tuple.first
                    |> Prompt.clear
                    |> (\state -> ( Prompt.line state, Prompt.feed "\u{001B}[A" state |> Tuple.first |> Prompt.line ))
                    |> Expect.equal ( "", "fog" )
        , test "decode rejects bad archive replies" <|
            \_ ->
                [ "null", "{}", "{\"version\":false}", "{\"version\":\"1\",\"files\":null}" ]
                    |> List.map (Decode.decodeString Archive.decoder)
                    |> List.all (\result -> Result.toMaybe result == Nothing)
                    |> Expect.equal True
        , test "only the synthetic files are available" <|
            \_ ->
                [ "docscan extract", "docscan extract ../secret.md", "docscan extract --json station.md" ]
                    |> List.map (Archive.parse [ "station.md" ])
                    |> List.all
                        (\action ->
                            case action of
                                Invalid _ ->
                                    True

                                _ ->
                                    False
                        )
                    |> Expect.equal True
        , test "file argument and explicit format" <|
            \_ ->
                Archive.parse [ "station.md" ] "docscan extract --format md docs/pages/files/station.md"
                    |> Expect.equal (Extract "station.md")
        , test "case insensitive, literal phrase search" <|
            \_ ->
                let
                    row : Archive.Row
                    row =
                        { name = "ferry.md", line = 5, section = "Departures", text = "Pier 4 at low tide." }
                in
                [ "  LoW TiDe ", "pier 4", ".*", "", "  ", "<svg>", String.repeat 65 "a" ]
                    |> List.map (\query -> Archive.search [ row ] query)
                    |> Expect.equal [ [ row ], [ row ], [], [], [], [], [] ]
        ]
